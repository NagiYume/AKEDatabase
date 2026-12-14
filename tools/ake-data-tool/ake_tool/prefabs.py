"""Export Unity prefab component trees at their original container paths."""
from __future__ import annotations

import base64
import hashlib
import json
import math
import os
from pathlib import Path
import re
import sys
import tempfile

from .asset_index import validate_relative_path
from .config import TOOL_ROOT, normalize_containers_filter
from .errors import ValidationError
from .file_copy import copy_file_contents
from .file_facts import file_digest
from .models import ProgressEvent
from .vfs_update import lock_work_vfs


def json_values(value):
    if isinstance(value, dict):
        return {key: json_values(item) for key, item in value.items()}
    if isinstance(value, (tuple, list)):
        return [json_values(item) for item in value]
    if isinstance(value, (bytes, bytearray)):
        return {'base64': base64.b64encode(value).decode('ascii')}
    if isinstance(value, int) and abs(value) > 2**53 - 1:
        return str(value)
    if isinstance(value, float) and not math.isfinite(value):
        return str(value)
    return value


def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temp = Path(stream.name)
    try:
        temp.write_bytes(data)
        os.replace(temp, path)
    finally:
        temp.unlink(missing_ok=True)


def json_bytes(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode('utf8')


def prefab_filter(config):
    value = normalize_containers_filter(config.prefab_containers_filter)
    if not value:
        raise ValidationError('请填写 Prefab 容器正则，全部匹配可使用 .*')
    try:
        return re.compile(value, re.IGNORECASE)
    except re.error as exc:
        raise ValidationError(f'Prefab 容器正则无效：{exc}') from exc


def prepared_version(config):
    blocks = json.loads((config.image_work_root / 'vfs-versions.json').read_bytes())['blocks']
    identities = set()
    for key in ('Bundle', 'InitialBundle', 'BundleManifest'):
        record = blocks.get(key, {})
        if not record.get('verified') or not record.get('files'):
            raise ValidationError(f'请先准备并校验 {key} VFS')
        identities.add(tuple(record.get(k) for k in ('seedVersion', 'mainVersion', 'initialVersion', 'hotfixVersion')))
    if len(identities) != 1 or not all(next(iter(identities))):
        raise ValidationError('Prefab 的三个 VFS 区块版本不一致')
    seed, main, initial, hotfix = identities.pop()
    return {'version': f'{seed}@{main}', 'hotfix': hotfix, 'initial': initial}


def document(root, asset):
    from UnityPy.exceptions import TypeTreeError
    sf = root.assets_file
    records = {}
    pending = [root.path_id]
    while pending:
        pid = pending.pop()
        if str(pid) in records:
            continue
        reader = sf.objects[pid]
        kind = reader.type.name
        try:
            value = reader.read_typetree()
        except (ValueError, NotImplementedError, TypeTreeError) as exc:
            records[str(pid)] = {'type': kind, 'decodeError': str(exc), 'raw': json_values(reader.get_raw_data())}
            continue
        records[str(pid)] = {'type': kind, 'data': json_values(value)}
        if kind == 'GameObject':
            links = (c['component'] for c in value['m_Component'])
        elif kind in ('RectTransform', 'Transform'):
            links = [value['m_GameObject'], *value['m_Children']]
        else:
            continue
        pending.extend(p['m_PathID'] for p in links if p['m_FileID'] == 0 and p['m_PathID'])
    return {'asset': asset, 'cab': sf.name, 'root': str(root.path_id),
            'externals': [e.name for e in sf.externals], 'objects': records}


def asset_file(root, relative):
    relative = validate_relative_path(relative, 'Prefab 文件')
    path = root / relative
    if not relative.lower().endswith('.prefab.json') or path.resolve() != path.absolute():
        raise ValidationError(f'Prefab 输出路径无效：{relative}')
    return path


def extract(config, token, progress):
    vendor = str(TOOL_ROOT / 'vendor' / 'UnityPy')
    if vendor not in sys.path:
        sys.path.insert(0, vendor)
    from UnityPy.endfield import EndfieldVFS
    from .blc import index_session
    pattern = prefab_filter(config)
    work = config.image_work_root
    with lock_work_vfs(work):
        identity = prepared_version(config)
        with index_session(work / 'VFS', work, lambda msg: progress(ProgressEvent('prefab_extract', msg)), token=token):
            vfs = EndfieldVFS(work / 'VFS')
            catalog = vfs.catalog
        paths = sorted((a for key, a in catalog.assets_by_path.items()
                        if key.endswith('.prefab') and pattern.search(key)), key=lambda a: (a.bundle_index, a.path))
        if not paths:
            raise ValidationError('VFS 没有与当前正则匹配的 Prefab')
        files = {}
        last_bundle = None
        (work / 'prefab-extracted.json').unlink(missing_ok=True)
        for i, asset in enumerate(paths, 1):
            token.raise_if_cancelled()
            path = asset.path.replace('\\', '/')
            relative = path + '.json'
            output = asset_file(work / 'prefab-output', relative)
            if last_bundle != asset.bundle_index:
                env = vfs.load_asset(path, with_dependencies=False)
                last_bundle = asset.bundle_index
            ptr = env.container[path.lower()]
            if ptr.m_FileID:
                vfs.load_asset(path, with_dependencies=True, environment=env)
            payload = json_bytes(document(ptr.deref(), path)) + b'\n'
            atomic_write(output, payload)
            files[relative] = {'size': len(payload), 'md5': hashlib.md5(payload).hexdigest()}
            progress(ProgressEvent('prefab_extract', path, i, len(paths)))
        receipt = {**identity, 'pattern': pattern.pattern, 'files': files}
        atomic_write(work / 'prefab-extracted.json', json_bytes(receipt))
        return {'prefab_asset_version': identity['version'], 'prefab_count': len(files)}


def verify_file(path, expected):
    if not path.is_file() or path.stat().st_size != expected['size'] or file_digest(path) != expected['md5']:
        raise ValidationError(f'Prefab 内容在解析或发布后已变化：{path}')


def publish(config, token, progress):
    work = config.image_work_root
    target = config.public_root / 'Prefab'
    with lock_work_vfs(work):
        receipt = json.loads((work / 'prefab-extracted.json').read_bytes())
        if (receipt['pattern'] != prefab_filter(config).pattern or
                any(receipt.get(k) != v for k, v in prepared_version(config).items())):
            raise ValidationError('正则或 VFS 已变化，请重新解析 Prefab')
        files = receipt['files']
        (work / 'prefab-published.json').unlink(missing_ok=True)
        for i, (name, record) in enumerate(files.items(), 1):
            token.raise_if_cancelled()
            source = asset_file(work / 'prefab-output', name)
            verify_file(source, record)
            destination = asset_file(target, name)
            copy_file_contents(source, destination, token)
            verify_file(destination, record)
            progress(ProgressEvent('prefab_publish', name, i, len(files)))
        atomic_write(work / 'prefab-published.json', json_bytes({**receipt, 'root': str(target.resolve())}))
        return {'prefab_asset_version': receipt['version'], 'prefab_published': len(files)}


def published_files(config, version, token):
    receipt = json.loads((config.image_work_root / 'prefab-published.json').read_bytes())
    root = config.public_root / 'Prefab'
    if (receipt.get('version') != version or receipt.get('root') != str(root.resolve())
            or receipt.get('pattern') != prefab_filter(config).pattern):
        raise ValidationError('Prefab 已发布文件与当前版本、正则或 public 目录不符，请重新解析并发布')
    for path, record in receipt['files'].items():
        token.raise_if_cancelled()
        verify_file(asset_file(root, path), record)
    return receipt['files']
