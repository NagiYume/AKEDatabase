"""Build the complete TableCfg export directly from BLC entries and cached results."""
from collections import defaultdict
from pathlib import Path, PureWindowsPath
import struct
import hashlib
import json

from ake_tool import blc, tablecfg_parser, unpacker
from ake_tool.config import AppConfig
from ake_tool.errors import CancelledError, ValidationError
from ake_tool.extract_cache import ExtractCache, parser_identity
from ake_stream.extraction_index import table_row, version_id
from ake_tool.models import ProgressEvent
from ake_tool.tablecfg_parser import TABLE_BLOCK, read_table_index

from .acquisition import Span


def _targets(entries, pending, token, progress):
    # Validate all logical names before writing the first result, independently of CHK arrival.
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
        selected.append((entry, relative))
    if not selected:
        raise ValidationError("BLC 中没有 TableCfg 文件")
    return selected


def _previous(resources):
    baseline = resources.plan.get('baseline')
    if baseline:
        try:
            version, entries = read_table_index(baseline / TABLE_BLOCK / f'{TABLE_BLOCK}.blc', resources.token)
            for entry in entries:
                yield Span.from_entry(entry, version)
        except CancelledError:
            raise
        except (OSError, ValueError, ValidationError, struct.error):
            resources.updater.emit('旧 TableCfg 索引不可用，按需请求远端正文')


def table_signature(files):
    return hashlib.sha256(json.dumps(files, sort_keys=True).encode()).hexdigest()


def export_tables(resources, output):
    updater = resources.updater
    token = updater.token
    block = resources.stage / 'VFS' / TABLE_BLOCK / f'{TABLE_BLOCK}.blc'

    def resolve_key(path):
        entry = resources.entries[path.relative_to(resources.stage).as_posix()]
        if not updater.matches(path, entry):
            raise ValidationError('BLC 与本版清单不符，停止运行时适配')
        resources.key = tablecfg_parser.runtime_table_key(
            AppConfig(image_work_dir=str(updater.root)), resources.plan['latest'],
            updater.client, updater.downloader, token, updater.progress)
        return resources.key

    version, items, _ = tablecfg_parser.open_table(block, token, resolve_key, read_table_index)
    selected = _targets(items, output, token, updater.progress)
    counts = resources.counts
    counts['tables'] = len(selected)
    scope = bytes.fromhex(parser_identity(Path(unpacker.__file__), Path(tablecfg_parser.__file__),
                                          Path(blc.__file__)))
    groups = defaultdict(list)
    for entry, relative in selected:
        span = Span.from_entry(entry, version)
        resources.validate(span)
        groups[span.identity].append((span, relative))

    files = {}
    index = updater.extraction
    sources = {relative: entry for entry, relative in selected}

    def write(group, data):
        digest = hashlib.md5(data).hexdigest()
        for _, relative in group:
            token.raise_if_cancelled()
            target = output / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            with target.open('xb') as stream:
                stream.write(data)
            files[relative.as_posix()] = [len(data), digest]
            if index:
                entry = sources[relative]
                if any(entry.content_md5):
                    index.put(table_row(version_id(resources.plan['latest']), entry.name, entry.length,
                                        entry.content_md5.hex(), relative.as_posix(), len(data), digest, scope.hex()))
            counts['written'] += 1

    # The decoder depends only on the plaintext and parser, not the logical filename.
    # Also accept verified name-keyed outputs from the earlier stream prototype.
    with ExtractCache(updater.root, 'tables', updater.emit) as cache:
        misses = {}
        for identity, group in groups.items():
            token.raise_if_cancelled()
            size, md5 = identity
            signature = scope + struct.pack('<Q', size) + md5
            name = '@body/' + md5.hex() + '-' + str(size)
            data = cache.get(name, signature) if any(md5) else None
            if data is None and any(md5):
                for _, relative in group:
                    data = cache.get(relative.as_posix(), signature)
                    if data is not None:
                        cache.put(name, signature, data)
                        break
            if data is None and index and any(md5):
                hit = index.lookup('table', md5.hex() + '/' + str(size), scope.hex())
                if hit is not None:
                    data = hit[1]
                    counts['indexed_tables'] += len(group)
            if data is None:
                misses[identity] = (name, signature)
            else:
                write(group, data)
                counts['reused_tables'] += len(group)

        updater.emit(f'TableCfg 共 {len(selected)} 张，直接复用 {counts["reused_tables"]} 张，'
                     f'待解析 {len(misses)} 份正文')
        spans = (groups[key][0][0] for key in misses)
        for identity, path in resources.resolve(spans, lambda: _previous(resources)):
            token.raise_if_cancelled()
            name, signature = misses[identity]
            data = unpacker._encode_table(path.read_bytes(), token)
            cache.put(name, signature, data)
            write(groups[identity], data)
            counts['decoded_tables'] += 1
            updater.progress(ProgressEvent('unpack', groups[identity][0][1].as_posix(),
                                           counts['written'], len(selected)))
    if counts['written'] != len(selected):
        raise ValidationError('TableCfg 导出不完整')
    return table_signature(files)
