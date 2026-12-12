"""Build verified extraction receipts from a Windows workspace and the published file inventory."""
from collections import Counter
from pathlib import Path
import hashlib
import json
import sqlite3
import re
import struct
import sys

from ake_tool import blc, tablecfg_parser, unpacker
from ake_tool.config import TOOL_ROOT
from ake_tool.extract_cache import ExtractCache, parser_identity
from .extraction_index import image_row, table_row
from .image_selection import dependency_signature, group_path, group_row, map_textures
from ake_tool.file_facts import file_digest
from ake_tool.native_asset_map import read_map, texture_path


def tables(cfg, version, inventory, token):
    root = cfg.work_root
    block = root / 'VFS/42A8FCA6/42A8FCA6.blc'
    _, entries = tablecfg_parser.read_table_index(block, token)
    scope = parser_identity(*[Path(m.__file__) for m in (unpacker, tablecfg_parser, blc)])
    db = root / '.ake-cache/tables.sqlite3'
    with ExtractCache(None, 'tables', print) as cache:
        cache.db = sqlite3.connect(db.as_uri() + '?mode=ro', uri=True)
        for e in entries:
            token.raise_if_cancelled()
            if 'TableCfg/' not in e.name or not any(e.content_md5):
                continue
            name = Path(e.name.split('TableCfg/', 1)[-1]).with_suffix('.json').as_posix()
            record = inventory.get(name)
            if not record:
                continue
            identity = bytes.fromhex(scope) + struct.pack('<Q', e.length) + e.content_md5
            data = cache.get(name, identity)
            if data is None or len(data) != record['size'] or hashlib.md5(data).hexdigest() != record['md5']:
                continue
            yield dict(table_row(version, e.name, e.length, e.content_md5.hex(), name,
                                 len(data), record['md5'], scope), published=True)


def images(cfg, version, inventory, path, token, stats, profile):
    vendor = str(TOOL_ROOT / 'vendor/UnityPy')
    if vendor not in sys.path:
        sys.path.insert(0, vendor)
    from UnityPy.endfield import EndfieldVFS
    from UnityPy.helpers.EndfieldManifest import normalize_path
    vfs = EndfieldVFS(cfg.work_root / 'VFS')
    catalog = vfs.catalog
    aliases = {}
    for name, entry in vfs.entries.items():
        logical = normalize_path(name)
        aliases[logical] = aliases[logical.removeprefix('data/bundles/windows/')] = entry
    game, entries = read_map(path)
    if game != 35:
        raise ValueError('Map 游戏类型不匹配')
    warnings = path.parent / 'unresolved-cabs.json'
    incomplete = {normalize_path(row['asset']) for row in json.loads(warnings.read_bytes())} if warnings.exists() else set()
    regex = re.compile(profile.image_containers_filter, re.IGNORECASE)
    selected = {k: a for k, a in catalog.assets_by_path.items() if regex.search(a.path.replace(chr(92), '/'))}
    groups = {k: a for k, a in selected.items() if group_path(k)}
    refs = map_textures(entries, inventory, groups)
    signatures = {}
    for logical, asset in groups.items():
        token.raise_if_cancelled()
        if asset.bundle_index not in signatures:
            signatures[asset.bundle_index] = dependency_signature(
                catalog, asset, lambda name: aliases[normalize_path(name)])
        row = group_row(version, asset.path, asset.asset_size, signatures[asset.bundle_index],
                        refs[logical], logical in incomplete)
        yield dict(row, filterDigest=profile.digest())
    counts = Counter(normalize_path(e.container) for e in entries)
    for e in entries:
        if e.type != 28:
            continue
        token.raise_if_cancelled()
        logical = normalize_path(e.container)
        if logical not in selected:
            continue
        if group_path(logical):
            stats['indirect'] += 1
            continue
        asset = catalog.assets_by_path.get(logical)
        if not asset or logical in incomplete or counts[logical] != 1:
            stats['ambiguous'] += 1
            continue
        owner = aliases.get(normalize_path(catalog.bundles[asset.bundle_index].name))
        if not owner or owner.offset != e.offset or normalize_path(e.source) != normalize_path(
                owner.chunk.relative_to(cfg.work_root / 'VFS').as_posix()):
            stats['locationMismatch'] += 1
            continue
        name = texture_path(e)
        file = inventory.get(name)
        png = cfg.public_root / 'images' / name
        if not file or not png.is_file() or png.stat().st_size != file['size'] or file_digest(png, token=token) != file['md5']:
            stats['outputMismatch'] += 1
            continue
        yield dict(image_row(version, e, asset.asset_size, file['size'], file['md5'], owner.name,
                             owner.md5.hex()), published=True, outputVersion=file['version'])
