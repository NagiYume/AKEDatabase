"""Build only the ranges needed by the existing Json and Unity decoders."""
from collections import defaultdict
from itertools import chain
import hashlib
import os
from pathlib import Path
import re
import struct
import sys

from ake_tool.config import TOOL_ROOT
from ake_tool.errors import CancelledError, ValidationError
from ake_tool.vfs_update import _atomic_json, identity

from .acquisition import Span


def selection(config, kind, image_config=None):
    if kind == 'image':
        return image_config.image_containers_filter
    if kind == 'prefab':
        from ake_tool.prefabs import prefab_filter
        return prefab_filter(config).pattern
    if kind == 'globalbuff':
        from ake_tool.globalbuff_export import PREFIX
        return PREFIX
    if kind == 'json':
        from ake_tool.json_host import schemas
        return hashlib.sha256(Path(schemas.__file__).read_bytes()).hexdigest()
    raise ValidationError('未知的分片资源操作')


def _json_inputs(root, key):
    from ake_tool.json_host.export_json import select_entries
    from ake_tool.json_host.schemas import DATASETS
    from ake_tool.json_host.vfs import Vfs
    vfs = Vfs(root, key)
    pairs = select_entries(vfs, set(DATASETS), None)
    # The host reads routing aliases from schema.source instead of entry.name.
    for entry, schema in pairs:
        source = vfs.find('JsonData', schema.source) if schema.source else entry
        if source is None:
            raise ValidationError('Json 路由源文件缺失')
        yield source
    if any(schema.encoding == 'memorypack' for _, schema in pairs):
        yield from (e for e in vfs.block('JsonData') if e.name.casefold().startswith('data/json/stringpool/'))
    if any(schema.encoding != 'raw' for _, schema in pairs):
        for block, path in [('ExtendData', 'Data/ExtendData/Main/StringPathHash.bin'),
                            ('InitialExtendData', 'Data/ExtendData/Initial/InitStringPathHash.bin')]:
            entry = vfs.find(block, path)
            if entry:
                yield entry
    if any(schema.dataset == 'LevelScriptData' for _, schema in pairs):
        entry = vfs.find('Table', 'Data/TableCfg/GlobalConst.bytes')
        if not entry:
            raise ValidationError('缺少 GlobalConst')
        yield entry


def _bundle_inputs(root, key, kind, pattern, images=None):
    from UnityPy.endfield import EndfieldVFS
    vfs = EndfieldVFS(root, key=key)
    regex = re.compile(pattern, re.IGNORECASE) if kind != 'globalbuff' else None
    # The desktop reader checks for a local CHK. Planning must precede that file.
    from UnityPy.helpers.EndfieldManifest import normalize_path
    aliases = {}
    for logical, entry in vfs.entries.items():
        canonical = normalize_path(logical)
        for alias in {canonical, canonical.removeprefix('data/bundles/windows/')}:
            if aliases.setdefault(alias, entry) != entry:
                raise ValidationError('Bundle 资源名称冲突')

    def lookup(name):
        entry = aliases.get(normalize_path(name))
        if entry is None:
            raise ValidationError(f'索引缺少依赖 Bundle {name}')
        return entry

    indexes = set()
    for name, asset in vfs.catalog.assets_by_path.items():
        path = asset.path.replace('\\', '/')
        if kind == 'image':
            match = regex.search(path)
        elif kind == 'prefab':
            match = name.endswith('.prefab') and regex.search(name)
        else:
            match = path.casefold().startswith(pattern) and path.casefold().endswith('.asset')
        if not match:
            continue
        if images is not None:
            owner = lookup(vfs.catalog.bundles[asset.bundle_index].name)
            if not images.select(asset, owner, root, vfs.catalog, lookup):
                continue
        indexes.add(asset.bundle_index)
    visited = set()
    while indexes:
        index = indexes.pop()
        if index in visited:
            continue
        visited.add(index)
        bundle = vfs.catalog.bundles[index]
        indexes.update(bundle.dependencies)
        indexes.update(bundle.direct_dependencies)
        yield lookup(bundle.name)


def _previous(vfs_root, key, kind):
    if kind == 'json':
        from ake_tool.json_host.vfs import BLOCKS, Vfs
        vfs = Vfs(vfs_root, key)
        for block, code in BLOCKS.items():
            if (vfs_root / code / (code + '.blc')).is_file():
                yield from vfs.block(block)
    else:
        from UnityPy.endfield import EndfieldVFS
        yield from EndfieldVFS(vfs_root, key=key).entries.values()


def mark_sparse(output):
    if os.name == 'nt':
        import ctypes
        import msvcrt
        handle = ctypes.c_void_p(msvcrt.get_osfhandle(output.fileno()))
        returned = ctypes.c_ulong()
        if not ctypes.windll.kernel32.DeviceIoControl(handle, 0x900C4, None, 0, None, 0,
                                                      ctypes.byref(returned), None):
            raise OSError('当前磁盘不支持稀疏文件')


def _materialize(resources, entries, previous=None):
    groups = defaultdict(set)
    by_chunk = defaultdict(list)
    # Lazy enumeration may discover an unknown layout. Include its probes in the
    # sparse view so isolated Json/Unity workers can repeat the same verification.
    samples = (sample for sample in resources.samples if not sample.chunk.exists())
    for entry in chain(entries, samples):
        resources.token.raise_if_cancelled()
        span = Span.from_entry(entry)
        resources.validate(span)
        if span not in groups[span.identity]:
            groups[span.identity].add(span)
            by_chunk[span.chunk].append(span)
    if not groups:
        if resources.images is not None and resources.images.unchanged:
            return {}
        raise ValidationError('没有匹配的资源条目')
    for spans in by_chunk.values():
        cursor = 0
        for span in sorted(spans, key=lambda item: (item.offset, item.size)):
            if span.offset < cursor:
                raise ValidationError(f'资源区间重叠 {span.chunk.name}')
            cursor = span.offset + span.size

    wanted = (next(iter(spans)) for spans in groups.values())
    paths = dict(resources.resolve(wanted, previous))
    for chunk, spans in by_chunk.items():
        # The host seeks by the official offsets. No unrelated bytes or end padding are required.
        with chunk.open('xb') as output:
            mark_sparse(output)
            for span in sorted(spans, key=lambda item: item.offset):
                resources.token.raise_if_cancelled()
                path = paths[span.identity]
                source = Span(path, 0, span.size, span.md5, None)
                output.seek(span.offset)
                with path.open('rb') as stream:
                    source.verify(stream, resources.key, resources.token, output=output, target=span)
    return {str(chunk.relative_to(resources.stage).as_posix()):
            [[s.offset, s.size, s.md5.hex()] for s in sorted(spans, key=lambda item: item.offset)]
            for chunk, spans in by_chunk.items()}


def prepare_view(resources, kind, pattern):
    root = resources.stage / 'VFS'
    key = resources.key
    baseline = resources.plan.get('baseline')
    coverage = {}

    def prior():
        if not baseline:
            return
        try:
            for entry in _previous(baseline, key, kind):
                yield Span.from_entry(entry)
        except CancelledError:
            raise
        except (OSError, ValueError, ValidationError, struct.error, EOFError):
            resources.updater.emit('历史资源索引不可用，继续按当前版本获取')

    if kind == 'json':
        entries = _json_inputs(root, key)
    else:
        vendor = str(TOOL_ROOT / 'vendor' / 'UnityPy')
        if vendor not in sys.path:
            sys.path.insert(0, vendor)
        from UnityPy.endfield import _read_index, normalize_path
        group = '1CDDBF1F'
        manifest = [e for e in _read_index(root / group / (group + '.blc'), key, {group: 4})
                    if normalize_path(e.name) == 'data/bundles/windows/manifest.hgmmap']
        if not manifest:
            raise ValidationError('BundleManifest 索引缺少 manifest.hgmmap')
        active = next((e for e in manifest if e.patch), manifest[0])
        coverage.update(_materialize(resources, [active]))
        entries = _bundle_inputs(root, key, kind, pattern, resources.images)
    coverage.update(_materialize(resources, entries, prior))
    if resources.images is not None:
        resources.images.finish_plan(resources)
    resources.token.raise_if_cancelled()
    _atomic_json(resources.stage / 'ready.json', {
        'version': identity(resources.plan['latest']), 'selection': [kind, pattern],
        'partial': True, 'entries': coverage,
    })
    return root
