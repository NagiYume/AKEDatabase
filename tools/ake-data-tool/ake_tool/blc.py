"""Shared BLC layout detection. File digests and the client version are not layout IDs."""
from __future__ import annotations

from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
import hashlib
import heapq
import json
import logging
from pathlib import Path
import struct
import zlib

from .errors import ValidationError

_PATCH = 0x00209C855B11B951
_HEADER = struct.Struct('<4siIQBI')
_CHUNK = struct.Struct('<16s16xQB')
_FILE = struct.Struct('<8x16s16sQQBB')
_WIDTHS = (0, 4, 8, 12, 16)
_CONTEXT = ContextVar('blc_job', default=None)


class BlcError(ValidationError, ValueError):
    """A damaged index or an unproven interpretation. Never retry as a network error."""


class NeedsRuntime(BlcError):
    """The envelope or a CRC-valid structure differs from all supported encodings."""


@dataclass(frozen=True, slots=True)
class Layout:
    prefix: int  # bytes before the name length, within the decrypted payload
    chunk_tag: int
    file_tag: int
    trailer: int


@dataclass(frozen=True, slots=True)
class Sample:
    chunk: Path
    offset: int
    size: int
    encrypted: bool
    seed: int
    version: int
    md5: bytes


@contextmanager
def index_session(root, work, emit, *, probe=None, token=None):
    """Scope callbacks to this job's input. Historical baselines must never use target URLs."""
    state = _CONTEXT.set((Path(root).resolve(), Path(work) if work else None, emit, probe, token, {}))
    try:
        yield
    finally:
        _CONTEXT.reset(state)


def _tag(data, position, width):
    if not width:
        return 0
    if width == 4:
        value = data[position]
    elif width == 8:
        value = struct.unpack_from('<Q', data, position)[0]
    else:
        value = int.from_bytes(data[position:position + width], 'little')
    if value == 0:
        return 0
    if (width == 4 and value == 1) or (width > 4 and value == _PATCH):
        return 1
    raise ValueError('未知补丁优先级标记')


def _parse(data, path, group, kind, version, layout, factory, token, *, collect=False, local_only=False):
    """Parse into a private list. Never expose partial entries during candidate selection."""
    p = layout.prefix
    length, = struct.unpack_from('<H', data, p)
    if not 0 < length <= 256:
        raise ValueError('异常区块名称长度')
    data[p + 2:p + 2 + length].decode('utf8')
    p += 2 + length
    code, _, expected, total, block_type, chunks = _HEADER.unpack_from(data, p)
    p += _HEADER.size
    end = len(data) - layout.trailer
    if code != group or (kind is not None and block_type != kind):
        raise ValueError('区块 ID 或类型不匹配')
    if chunks * (45 + layout.chunk_tag) + expected * (60 + layout.file_tag) > end - p:
        raise ValueError('记录数超出索引长度')
    files = []
    samples = []
    for _ in range(chunks):
        chunk_id, size, typ = _CHUNK.unpack_from(data, p)
        p += _CHUNK.size
        _tag(data, p, layout.chunk_tag)
        p += layout.chunk_tag
        count, = struct.unpack_from('<I', data, p)
        p += 4
        if typ != block_type or count > expected - len(files) or size > total:
            raise ValueError('CHK 类型、大小或条目数不匹配')
        total -= size
        chunk = path.parent / (chunk_id.hex().upper() + '.chk')
        sample_chunk = collect and (not local_only or chunk.is_file())
        for _ in range(count):
            if token and not len(files) % 1024:
                token.raise_if_cancelled()
            length, = struct.unpack_from('<H', data, p)
            p += 2
            if not length or p + length + _FILE.size > end:
                raise ValueError('路径长度越界')
            name = data[p:p + length].decode('utf8').replace('\\', '/')
            p += length
            ref, md5, offset, length, typ, enc = _FILE.unpack_from(data, p)
            p += _FILE.size
            if typ != block_type or ref != chunk_id or enc > 1 or offset + length > size:
                raise ValueError('条目类型、引用、加密标记或边界异常')
            seed = 0
            if enc:
                seed, = struct.unpack_from('<Q', data, p)
                p += 8
            patch = _tag(data, p, layout.file_tag)
            p += layout.file_tag
            if p > end:
                raise ValueError('记录超过尾部')
            files.append(factory(name, chunk, offset, length, bool(enc), seed, md5, patch, version))
            if sample_chunk and length and any(md5):
                # Keep only two small samples, at different physical positions.
                if not samples or length < samples[0][2].size or len(samples) < 2:
                    sample = Sample(chunk, offset, length, bool(enc), seed, version, md5)
                    if all((chunk, offset) != (s.chunk, s.offset) for _, _, s in samples):
                        heapq.heappush(samples, (-length, len(files), sample))
                        if len(samples) > 2:
                            heapq.heappop(samples)
    if len(files) != expected or total or p != end:
        raise ValueError('文件数、CHK 总长度或尾部位置不符')
    return files, [item[2] for item in samples]


def _local_probe(sample, key, token):
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms

    decoder = None
    if sample.encrypted:
        nonce = struct.pack('<IIQ', 1, sample.version, sample.seed)
        decoder = Cipher(algorithms.ChaCha20(key, nonce), None).decryptor()
    remaining = sample.size
    digest = hashlib.md5()
    with sample.chunk.open('rb') as stream:
        stream.seek(sample.offset)
        while remaining:
            if token:
                token.raise_if_cancelled()
            buf = stream.read(min(remaining, 1024**2))
            if not buf:
                raise BlcError(f'抽样 CHK 截断 {sample.chunk.name}')
            digest.update(decoder.update(buf) if decoder else buf)
            remaining -= len(buf)
    if digest.digest() != sample.md5:
        raise BlcError(f'抽样正文 MD5 不符，拒绝采用候选布局 {sample.chunk.name}')


def _hint(path):
    try:
        if path.stat().st_size > 1024:
            return None, None
        record = json.loads(path.read_bytes())
        values = record.get('layout') if isinstance(record, dict) else None
        if isinstance(values, list) and len(values) == 4 and all(type(x) is int for x in values):
            return Layout(*values), record.get('sha256')
    except (OSError, ValueError, RecursionError):
        pass
    return None, None


def _candidates(data, group):
    # Locate the name by its length and the following raw group identifier.
    # The early layout has its version in the trailer instead of the prefix.
    for prefix in range(4, 41, 4):
        n, = struct.unpack_from('<H', data, prefix)
        if not 0 < n <= 256 or data[prefix + 2 + n:prefix + 6 + n] != group:
            continue
        for cw in _WIDTHS:
            for fw in _WIDTHS:
                yield Layout(prefix, cw, fw, 18 if prefix == 4 else 14)


def _known_layout(data, fmt):
    if fmt in (4, 5):
        width = 4 if fmt == 4 else 8
        return Layout(8, width, width, 14)
    if struct.unpack_from('<I', data, len(data) - 18)[0] == 3:
        return Layout(4, 0, 0, 18)
    return None


def read_index(path, key, decrypt, factory, *, group, kind=None, token=None):
    """Check the envelope once. Fall back only on structural failures, never on bad CRC."""
    context = _CONTEXT.get()
    work = probe = None
    emit = logging.getLogger(__name__).info
    confirmed = {}
    if context and path.resolve().is_relative_to(context[0]):
        _, work, emit, probe, cancel, confirmed = context
        token = token or cancel
    if token:
        token.raise_if_cancelled()
    raw = path.read_bytes()
    if len(raw) < 12 + 4 + 2 + _HEADER.size + 14:
        raise BlcError(f'BLC 截断 {path.name}')
    version, = struct.unpack_from('<I', raw)
    version = version if version <= 10 else 3
    data = decrypt(raw[12:], raw[:12], key)
    group = bytes.fromhex(group)
    fmt, = struct.unpack_from('<I', data)
    layouts = list(_candidates(data, group))
    if zlib.crc32(memoryview(data)[:-4]) != struct.unpack_from('<I', data, len(data) - 4)[0]:
        if not layouts:
            raise NeedsRuntime(f'BLC 头部和 CRC 均无法识别，需核对原文件及同版本运行时 {path.name}')
        raise BlcError(f'BLC CRC32 不符，停止读取 {path.name}')
    if not layouts:
        raise NeedsRuntime(f'BLC 未找到匹配的区块头 {path.name}')
    default = _known_layout(data, fmt)
    reason = f'布局字段 {fmt}'
    if default in layouts:
        try:
            files, _ = _parse(data, path, group, kind, version, default, factory, token)
            return version, files
        except (struct.error, IndexError, ValueError) as exc:
            reason = str(exc)
    if token:
        token.raise_if_cancelled()
    # Hints are non-authoritative. A fresh index must still have one unique parse and
    # independent body evidence. A second reader of this same job reuses its proof.
    fingerprint = hashlib.sha256(raw).hexdigest()
    hint = work / '.ake-cache' / 'blc-layouts' / f'{group.hex()}-{fmt}.json' if work else None
    saved, saved_digest = _hint(hint) if hint else (None, None)
    preferred = confirmed.get(fingerprint) or saved
    if preferred in layouts:
        layouts.remove(preferred)
        layouts.insert(0, preferred)
    emit(f'{path.name} {reason}，检查候选布局')
    chosen = None
    for layout in layouts:
        if token:
            token.raise_if_cancelled()
        if layout == default:
            continue
        try:
            entries, samples = _parse(data, path, group, kind, version, layout, factory, token, collect=True,
                                      local_only=probe is None)
        except (struct.error, IndexError, ValueError):
            continue
        if chosen is not None:
            raise NeedsRuntime(f'{path.name} 多种布局均可解释索引，拒绝猜测')
        chosen = layout, entries, samples
        if layout == confirmed.get(fingerprint):
            break
    if chosen is None:
        raise NeedsRuntime(f'{path.name} 没有可信布局（{reason}），需要同版本的运行时信息')
    layout, files, samples = chosen
    if not samples:
        raise BlcError(f'{path.name} 缺少可验证的正文摘要')
    if fingerprint not in confirmed:
        same_index = layout == saved and saved_digest == fingerprint
        for sample in samples:
            if probe is None:
                _local_probe(sample, key, token)
            else:
                probe(sample, key, token, same_index=same_index)
        if token:
            token.raise_if_cancelled()
        confirmed[fingerprint] = layout
        if hint and not same_index:
            from .file_copy import is_directory_link, is_linked_file
            from .vfs_update import _atomic_json
            try:
                if not (is_directory_link(hint.parent.parent) or is_directory_link(hint.parent)
                        or is_linked_file(hint)):
                    _atomic_json(hint, dict(sha256=fingerprint, layout=[
                        layout.prefix, layout.chunk_tag, layout.file_tag, layout.trailer]))
            except OSError as exc:
                emit(f'无法保存 BLC 布局提示 {exc}')
        emit(f'{path.name} 通过结构及 {len(samples)} 个正文验证，采用 {layout}')
    return version, files
