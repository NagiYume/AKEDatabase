from __future__ import annotations

from contextlib import ExitStack
import hashlib
import json
import shutil
import struct
import subprocess
from pathlib import Path, PureWindowsPath

from .blc import index_session
from .errors import AkeToolError, CancelledError, ValidationError
from .extract_cache import ExtractCache, parser_identity
from .file_copy import assert_no_linked_files
from .models import CancellationToken, ProgressCallback, ProgressEvent, null_progress
from .tablecfg_parser import TABLE_BLOCK, SparkDecoder, decrypt, open_table, require_crypto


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
        resolve_key=None,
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
        with index_session(source_root, cache_root, lambda msg: progress(ProgressEvent("unpack", msg)), token=token):
            version, entries, key = open_table(block, token, resolve_key)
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
            path_key = relative.as_posix().casefold()
            if path_key in targets:
                raise ValidationError(f"重复 TableCfg 输出路径：{entry.name}")
            targets.add(path_key)
            if not entry.chunk.is_file() or entry.offset + entry.length > entry.chunk.stat().st_size:
                raise ValidationError(f"TableCfg chunk 缺失或截断：{entry.chunk} ({entry.name})")
            selected.append((entry, relative))
        if not selected:
            raise ValidationError("BLC 中没有 TableCfg 文件")

        token.raise_if_cancelled()
        output_root.parent.mkdir(parents=True, exist_ok=True)
        _remove_directory(output_root, output_root.parent)
        pending.mkdir(parents=True)
        progress(ProgressEvent("unpack", f"启动 Python TableCfg 解析，共 {len(selected)} 个文件"))
        scope = bytes.fromhex(parser_identity(Path(__file__), Path(__file__).with_name("tablecfg_parser.py"),
                                              Path(__file__).with_name("blc.py")))

        def log(message):
            progress(ProgressEvent("unpack", message))

        # Promote only a complete export, never partially parsed tables.
        with ExtractCache(cache_root, "tables", log) as cache:
            try:
                self._export(selected, pending, version, token, progress, scope, cache, key)
                token.raise_if_cancelled()
                data_root = output_root / "data"
                data_root.mkdir()
                pending.rename(data_root / "TableCfg")
                log(f"TableCfg 复用 {cache.hits} 张，重新解析 {len(selected) - cache.hits} 张")
                return data_root
            finally:
                if pending.exists():
                    _remove_directory(pending, output_root)

    @staticmethod
    def _export(selected, pending, version, token, progress, scope, cache, key):
        with ExitStack() as stack:
            streams = {}
            for index, (entry, relative) in enumerate(selected, 1):
                token.raise_if_cancelled()
                try:
                    name = relative.as_posix()
                    identity = (scope + struct.pack("<Q", entry.length) + entry.content_md5
                                if len(entry.content_md5) == 16 and any(entry.content_md5) else None)
                    data = cache.get(name, identity) if identity else None
                    if data is None:
                        if entry.chunk not in streams:
                            streams[entry.chunk] = stack.enter_context(entry.chunk.open("rb"))
                        stream = streams[entry.chunk]
                        stream.seek(entry.offset)
                        payload = stream.read(entry.length)
                        if len(payload) != entry.length:
                            raise ValidationError("TableCfg chunk 读取截断")
                        if entry.encrypted:
                            payload = decrypt(payload, struct.pack("<IQ", version, entry.seed), token, key)
                        if not identity or hashlib.md5(payload).digest() != entry.content_md5:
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
                progress(ProgressEvent("unpack", f"已解析 {relative.as_posix()}", index, len(selected),
                                       details={"file_name": relative.as_posix()}))
