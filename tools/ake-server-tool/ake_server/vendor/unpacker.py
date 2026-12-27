from __future__ import annotations

from contextlib import ExitStack, closing
import hashlib
import json
import shutil
import struct
import subprocess
from pathlib import Path, PureWindowsPath

from .errors import AkeToolError, CancelledError, ValidationError
from .extract_cache import ExtractCache, parser_identity
from .file_copy import assert_no_linked_files
from .models import CancellationToken, ProgressCallback, ProgressEvent, null_progress
from .tablecfg_parser import TABLE_BLOCK, SparkDecoder, decrypt, read_table_index, require_crypto


def _encode_table(payload: bytes, token: CancellationToken) -> bytes:
    if payload.lstrip().startswith((b"{", b"[")) or payload.startswith(b"\xef\xbb\xbf"):
        value = json.loads(payload.decode("utf-8-sig"))
    else:
        value = SparkDecoder(payload, token).decode()
    encoder = json.JSONEncoder(ensure_ascii=False, indent=2, allow_nan=False)
    result = bytearray()
    batch = []
    for fragment in encoder.iterencode(value):
        batch.append(fragment)
        if len(batch) == 8192:
            token.raise_if_cancelled()
            result.extend("".join(batch).encode("utf-8"))
            batch.clear()
    result.extend("".join(batch).encode("utf-8"))
    result.append(10)
    return bytes(result)


def format_command(command: list[str]) -> str:
    # Shared by subprocess launchers when displaying commands.
    return subprocess.list2cmdline([str(argument) for argument in command])


def _remove_directory(path: Path, allowed_parent: Path) -> None:
    resolved = path.resolve()
    parent = allowed_parent.resolve()
    if resolved == parent or parent not in resolved.parents:
        raise AkeToolError(f"拒绝删除工作目录以外的路径：{resolved}")
    if resolved.exists():
        shutil.rmtree(resolved)


class PythonTableUnpacker:
    def unpack(
        self,
        source_root: Path,
        output_root: Path,
        token: CancellationToken,
        progress: ProgressCallback = null_progress,
        *,
        cache_root: Path | None = None,
        remote=None,
    ) -> Path:
        token.raise_if_cancelled()
        require_crypto()
        source_root = source_root.resolve()
        output_root = output_root.resolve()
        if source_root == output_root or source_root in output_root.parents or output_root in source_root.parents:
            raise ValidationError("TableCfg 输入与输出目录不能相互包含")
        assert_no_linked_files(source_root, "TableCfg Python 输入目录")
        block = source_root / "VFS" / TABLE_BLOCK / f"{TABLE_BLOCK}.blc"
        if not block.is_file():
            raise FileNotFoundError(f"TableCfg BLC 不存在：{block}")
        progress(ProgressEvent("unpack", "读取 TableCfg BLC 索引（Python）"))
        version, entries = read_table_index(block, token)
        pending = output_root / ".tablecfg-pending"
        selected = []
        targets = set()
        for entry in entries:
            token.raise_if_cancelled()
            parts = entry.name.replace("\\", "/").split("/")
            if "TableCfg" not in parts:
                progress(ProgressEvent("unpack", f"非 TableCfg 条目，未导出：{entry.name}", level="warning"))
                continue
            relative_parts = parts[parts.index("TableCfg") + 1:]
            if not relative_parts or any(
                part in ("", ".", "..") or ":" in part or PureWindowsPath(part).is_reserved()
                or part.endswith((" ", ".")) or any(c in part for c in '<>"|?*')
                for part in relative_parts
            ):
                raise ValidationError(f"不安全的 TableCfg 路径：{entry.name}")
            relative = Path(*relative_parts).with_suffix(".json")
            target = (pending / relative).resolve()
            if pending not in target.parents:
                raise ValidationError(f"TableCfg 输出路径越界：{entry.name}")
            key = relative.as_posix().casefold()
            if key in targets:
                raise ValidationError(f"重复 TableCfg 输出路径：{entry.name}")
            targets.add(key)
            if remote is not None:
                remote.validate(entry)
            elif not entry.chunk.is_file() or entry.offset + entry.length > entry.chunk.stat().st_size:
                raise ValidationError(f"TableCfg chunk 缺失或截断：{entry.chunk} ({entry.name})")
            selected.append((entry, relative))
        if not selected:
            raise ValidationError("BLC 中没有 TableCfg 文件")

        token.raise_if_cancelled()
        output_root.parent.mkdir(parents=True, exist_ok=True)
        _remove_directory(output_root, output_root.parent)
        pending.mkdir(parents=True)
        progress(ProgressEvent("unpack", f"启动 Python TableCfg 解析，共 {len(selected)} 个文件"))
        scope = bytes.fromhex(parser_identity(Path(__file__), Path(__file__).with_name("tablecfg_parser.py")))

        def log(message):
            progress(ProgressEvent("unpack", message))

        # Promote only a complete export, never partially parsed tables.
        with ExtractCache(cache_root, "tables", log) as cache:
            try:
                self._export(selected, pending, version, token, progress, scope, cache, remote)
                token.raise_if_cancelled()
                data_root = output_root / "data"
                data_root.mkdir()
                pending.rename(data_root / "TableCfg")
                total = len(selected)
                progress(ProgressEvent("unpack", f"TableCfg 复用 {cache.hits} 张，重新解析 {total - cache.hits} 张",
                                       total, total, details={"cache_hits": cache.hits}))
                return data_root
            finally:
                if pending.exists():
                    _remove_directory(pending, output_root)

    @staticmethod
    def _inputs(selected, pending, token, progress, scope, cache, remote):
        missing = []
        with ExitStack() as stack:
            streams = {}
            for entry, relative in selected:
                token.raise_if_cancelled()
                identity = None
                if len(entry.content_md5) == 16 and any(entry.content_md5):
                    identity = scope + struct.pack("<Q", entry.length) + entry.content_md5
                data = cache.get(relative.as_posix(), identity) if identity else None
                if data is not None:
                    yield entry, relative, identity, data, None
                elif remote is not None:
                    missing.append((entry, relative, identity))
                else:
                    if entry.chunk not in streams:
                        streams[entry.chunk] = stack.enter_context(entry.chunk.open("rb"))
                    yield entry, relative, identity, None, streams[entry.chunk]
        if missing:
            yield from remote.read_missing(missing, pending, token, progress)

    @classmethod
    def _export(cls, selected, pending, version, token, progress, scope, cache, remote):
        with closing(cls._inputs(selected, pending, token, progress, scope, cache, remote)) as inputs:
            for index, (entry, relative, identity, data, stream) in enumerate(inputs, 1):
                token.raise_if_cancelled()
                try:
                    name = relative.as_posix()
                    if data is None:
                        stream.seek(entry.offset)
                        payload = stream.read(entry.length)
                        if len(payload) != entry.length:
                            raise ValidationError("TableCfg chunk 读取截断")
                        if entry.encrypted:
                            payload = decrypt(payload, struct.pack("<IQ", version, entry.seed), token)
                        if not identity or hashlib.md5(payload).digest() != entry.content_md5:
                            if remote is not None:
                                raise ValidationError("TableCfg 流式正文 MD5 不匹配")
                            identity = scope + hashlib.sha256(payload).digest()
                            data = cache.get(name, identity)
                        if data is None:
                            data = _encode_table(payload, token)
                            cache.put(name, identity, data)
                    token.raise_if_cancelled()
                    target = pending / relative
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(data)
                except CancelledError:
                    raise
                except Exception as exc:
                    raise ValidationError(f"Python TableCfg 解析失败：{entry.name}：{exc}") from exc
                # Both cache hits and fresh exports already have the exact upload bytes here.
                progress(ProgressEvent("unpack", f"已解析 {name}", index, len(selected),
                                       details={"file_name": name, "size": len(data),
                                                "md5": hashlib.md5(data).hexdigest(),
                                                "sha256": hashlib.sha256(data).hexdigest()}))
