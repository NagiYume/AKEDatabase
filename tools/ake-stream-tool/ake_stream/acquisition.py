"""Resolve indexed plaintext by content, independently of version, CHK name or layout."""
from __future__ import annotations

from collections import Counter, defaultdict
from contextlib import contextmanager
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
import hashlib
import os
from pathlib import Path
import struct
import tempfile

import requests

from ake_tool.errors import CancelledError, ValidationError
from ake_tool.file_copy import copy_file_contents, is_directory_link, is_linked_file
from ake_tool.file_facts import file_digest, remember_digest
from ake_tool.models import ProgressEvent


def stream_cipher(nonce, key):
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms
    return Cipher(algorithms.ChaCha20(key, struct.pack('<I', 1) + nonce), None).decryptor()


@dataclass(frozen=True)
class Span:
    chunk: Path
    offset: int
    size: int
    md5: bytes
    nonce: bytes | None

    @classmethod
    def from_entry(cls, entry, version=None):
        length = entry.size if hasattr(entry, 'size') else entry.length
        digest = entry.md5 if hasattr(entry, 'md5') else entry.content_md5
        seed = entry.iv_seed if hasattr(entry, 'iv_seed') else entry.seed
        nonce = struct.pack('<IQ', entry.version if version is None else version, seed) if entry.encrypted else None
        return cls(entry.chunk, entry.offset, length, digest, nonce)

    @property
    def identity(self):
        return self.size, self.md5

    def verify(self, stream, key, token, *, output=None, target=None, origin=0):
        """Check plaintext in bounded buffers, optionally writing a new CHK layout."""
        stream.seek(self.offset - origin)
        decoder = stream_cipher(self.nonce, key) if self.nonce else None
        encoder = stream_cipher(target.nonce, key) if target and target.nonce else None
        digest = hashlib.md5()
        remaining = self.size
        while remaining:
            token.raise_if_cancelled()
            data = stream.read(min(remaining, 1024**2))
            if not data:
                raise ValidationError('CHK 分片截断')
            remaining -= len(data)
            if decoder:
                data = decoder.update(data)
            digest.update(data)
            if output is not None:
                output.write(encoder.update(data) if encoder else data)
        if decoder:
            decoder.finalize()
        if encoder:
            encoder.finalize()
        if digest.digest() != self.md5:
            raise ValidationError('CHK 分片摘要不符')


def windows_for(spans, cost, strict=False):
    """A window owns all entries it covers. Never split a single encrypted entry."""
    windows = []
    gap = 0 if strict else min(cost, 256 * 1024)
    for span in sorted(spans, key=lambda item: item.offset):
        end = span.offset + span.size
        if windows and span.offset <= windows[-1][1] + gap:
            start, previous, items = windows[-1]
            items.append(span)
            windows[-1] = start, max(end, previous), items
        else:
            windows.append((span.offset, end, [span]))
    return windows


@contextmanager
def pending_file(path, token):
    path.parent.mkdir(parents=True, exist_ok=True)
    if is_directory_link(path.parent) or is_linked_file(path):
        raise ValidationError(f'拒绝链接的缓存文件 {path.name}')
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False, suffix='.pending') as stream:
        temp = Path(stream.name)
        try:
            yield stream
            stream.close()
            token.raise_if_cancelled()
            os.replace(temp, path)
        finally:
            stream.close()
            temp.unlink(missing_ok=True)


class Resources:
    """One job. Publish only authenticated entries, even if a later range fails."""

    def __init__(self, updater, plan, stage, key):
        self.updater = updater
        self.token = updater.token
        self.manager = updater.downloader
        self.plan = plan
        self.entries = {e.name: e for e in plan['entries']}
        self.stage = stage
        self.root = updater.root / 'objects'
        self.key = key
        self.counts = Counter()
        self.samples = []
        self.images = None
        if is_directory_link(self.root):
            raise ValidationError('正文缓存目录是链接')

    def path(self, span):
        if len(span.md5) != 16 or not any(span.md5) or span.size < 0:
            raise ValidationError(f'缺少可信的条目摘要或长度 {span.chunk.name}')
        digest = span.md5.hex()
        path = self.root / digest[:2] / f'{digest}-{span.size}'
        if is_directory_link(path.parent) or is_linked_file(path):
            raise ValidationError('拒绝链接的正文缓存')
        return path

    def validate(self, span):
        name = span.chunk.relative_to(self.stage).as_posix()
        entry = self.entries.get(name)
        if (not entry or not name.endswith('.chk') or span.offset < 0 or span.size < 0
                or span.offset + span.size > entry.size):
            raise ValidationError(f'条目位置超出官方索引 {name}')
        return name

    def indexes(self):
        # BLC cache uses the official encrypted file digest, separately from plaintext.
        for name, entry in self.entries.items():
            if not name.endswith('.blc'):
                continue
            self.token.raise_if_cancelled()
            cache = self.updater.root / 'blc' / entry.md5.lower()
            if is_directory_link(cache.parent) or is_linked_file(cache):
                raise ValidationError('拒绝链接的 BLC 缓存')
            if not self.updater.matches(cache, entry):
                _, source = self.plan['sources'][name]
                with pending_file(cache, self.token) as out:
                    if source and self.updater.matches(source, entry):
                        data = source.read_bytes()
                        if len(data) != entry.size or hashlib.md5(data).hexdigest() != entry.md5.lower():
                            raise ValidationError('本地 BLC 在复制期间变化')
                        out.write(data)
                    else:
                        with self.manager._worker_session() as session:
                            self.manager.read_object(session, self.plan['entry_parts'][name].path,
                                                     entry, out, self.token)
                remember_digest(cache, 'md5', entry.md5.lower())
            else:
                self.counts['index_hits'] += 1
            copy_file_contents(cache, self.stage / name, self.token)

    def probe(self, sample, key, token, *, same_index=False):
        """An unseen index requires independent evidence from this release."""
        if key != self.key:
            raise ValidationError('BLC 与当前任务的解码参数不符')
        span = Span.from_entry(sample)
        name = self.validate(span)
        entry = self.entries[name]
        if same_index:
            cached = self.path(span)
            if (cached.is_file() and cached.stat().st_size == span.size
                    and file_digest(cached, 'md5', token) == span.md5.hex()):
                self.samples.append(sample)
                self.counts['layout_sample_hits'] += 1
                return
        source = self.plan['sources'][name][1]
        if source and self.updater.matches(source, entry):
            with source.open('rb') as stream:
                self._save(span, stream)
        else:
            base = self.plan['entry_parts'][name].path
            with self.manager._worker_session() as session, tempfile.TemporaryFile(dir=self.stage) as data:
                self.manager.read_range(session, base, entry, span.offset, span.offset + span.size, data, token)
                self._save(span, data, span.offset)
        self.samples.append(sample)
        self.counts['layout_samples'] += 1

    def _save(self, span, src, origin=0):
        path = self.path(span)
        with pending_file(path, self.token) as output:
            span.verify(src, self.key, self.token, output=output, origin=origin)
        remember_digest(path, 'md5', span.md5.hex())
        return path

    def _obtain(self, name, spans):
        entry = self.entries[name]
        base = self.plan['entry_parts'][name].path
        _, source = self.plan['sources'][name]
        received = {}
        if source and self.updater.matches(source, entry):
            with source.open('rb') as stream:
                for span in spans:
                    received[span.identity] = self._save(span, stream)
            return received, 'baseline_entries'
        cost = self.manager.request_cost
        strict = self.manager.strict_ranges
        windows = windows_for(spans, cost, strict)
        needed = sum(end - start for start, end, _ in windows)
        # Avoid a full fetch just because the object is small or the request count is high.
        use_ranges = strict or (needed < entry.size and
                                 (needed * 2 <= entry.size or needed + (len(windows) - 1) * cost < entry.size))
        with self.manager._worker_session() as session:
            if use_ranges:
                try:
                    for start, end, items in windows:
                        with tempfile.SpooledTemporaryFile(max_size=2 * 1024**2, dir=self.stage) as data:
                            self.manager.read_range(session, base, entry, start, end, data, self.token)
                            for span in items:
                                received[span.identity] = self._save(span, data, start)
                    return received, 'downloaded_entries'
                except CancelledError:
                    raise
                except (requests.RequestException, ValidationError) as exc:
                    if strict:
                        raise
                    self.manager._count('fallbacks')
                    self.updater.emit(f'区间不可用，临时读取完整文件 {name} ({type(exc).__name__})')
            # The object is temporary, never a patch baseline. Persist only verified requested plaintext.
            with tempfile.TemporaryFile(dir=self.stage) as data:
                self.manager.read_object(session, base, entry, data, self.token)
                for span in spans:
                    if span.identity not in received:
                        received[span.identity] = self._save(span, data)
        return received, 'downloaded_entries'

    def resolve(self, spans, previous=None):
        """Yield one verified path per unique identity. The caller fans out aliases."""
        unique = {}
        for span in spans:
            self.token.raise_if_cancelled()
            self.validate(span)
            self.counts['entries'] += 1
            unique.setdefault(span.identity, span)
        self.counts['unique_entries'] += len(unique)
        missing = {}
        for identity, span in unique.items():
            self.token.raise_if_cancelled()
            path = self.path(span)
            if path.is_file() and path.stat().st_size == span.size and (
                    file_digest(path, 'md5', self.token) == span.md5.hex()):
                self.counts['raw_hits'] += 1
                yield identity, path
            elif not span.size:
                from io import BytesIO
                yield identity, self._save(span, BytesIO(), span.offset)
            else:
                missing[identity] = span

        if missing and previous:
            for old in previous():
                self.token.raise_if_cancelled()
                if old.identity not in missing or not old.chunk.is_file() or is_linked_file(old.chunk):
                    continue
                try:
                    with old.chunk.open('rb') as source:
                        path = self._save(old, source)
                except (OSError, ValidationError):
                    continue
                del missing[old.identity]
                self.counts['baseline_entries'] += 1
                yield old.identity, path
                if not missing:
                    break

        groups = defaultdict(list)
        for span in missing.values():
            groups[self.validate(span)].append(span)
        if not groups:
            return
        self.counts['planned_chunks'] += len(groups)
        self.updater.emit(f'需获取 {len(missing)} 个正文，涉及 {len(groups)} 个 CHK')
        with ThreadPoolExecutor(max_workers=min(8, self.manager.concurrency, len(groups)),
                                thread_name_prefix='ake-stream') as pool:
            jobs = [pool.submit(self._obtain, name, batch) for name, batch in groups.items()]
            try:
                for done, future in enumerate(as_completed(jobs), 1):
                    self.token.raise_if_cancelled()
                    files, category = future.result()
                    self.counts[category] += len(files)
                    self.updater.progress(ProgressEvent('按需获取', f'已处理 {done}/{len(jobs)} 个 CHK',
                                                        done, len(jobs)))
                    yield from files.items()
            finally:
                for job in jobs:
                    job.cancel()
