"""Adapters for local-only exports. Decoder inputs live only for the duration of a job."""
import base64
import os
import re
import sys
from pathlib import Path

from ake_tool.errors import AkeToolError, ValidationError
from ake_tool.file_copy import is_linked_file
from ake_tool.vfs_update import _atomic_json


def _prefabs(root, output, pattern, updater):
    from UnityPy.endfield import EndfieldVFS
    from ake_tool.prefabs import asset_file, document, json_bytes

    vfs = EndfieldVFS(root)
    match = re.compile(pattern, re.IGNORECASE)
    selected = sorted((a for name, a in vfs.catalog.assets_by_path.items()
                       if name.endswith('.prefab') and match.search(name)),
                      key=lambda asset: (asset.bundle_index, asset.path))
    if not selected:
        raise ValidationError('没有匹配的 Prefab')
    current = None
    for asset in selected:
        updater.token.raise_if_cancelled()
        path = asset.path.replace('\\', '/')
        target = asset_file(output, path + '.json')
        if current != asset.bundle_index:
            env = vfs.load_asset(path, with_dependencies=False)
            current = asset.bundle_index
        ptr = env.container[path.lower()]
        if ptr.m_FileID:
            vfs.load_asset(path, with_dependencies=True, environment=env)
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open('xb') as stream:
            stream.write(json_bytes(document(ptr.deref(), path)) + b'\n')
    return {'written': len(selected)}


def _images(root, output, runtime, pattern, encoded, updater, images):
    from ake_tool.json_unpacker import _run_host
    from ake_tool.native_asset_map import validate_delta_outputs

    textures = output / 'png'
    textures.mkdir()
    command = [sys.executable, '-u', str(Path(__file__).with_name('image_worker.py')), str(root),
               str(output), str(textures), str(images.selection_path), '-', str(output / 'assets.remote.map'), '0']
    builtins = runtime / 'Endfield_Data' / 'Resources'
    if (builtins / 'unity default resources').is_file():
        command.extend(['--unity-resources', str(builtins)])
    summary = {}

    def progress(line):
        if line.startswith('AKE_MAP_RESULT|'):
            summary.update((key, int(value)) for key, value in
                           (field.split('=', 1) for field in line.split('|')[1:]))
        updater.emit(line)

    code, _, _ = _run_host(command, updater.token, progress, 'STREAM_UNUSED_JSON_MARKER ',
                           7200, 900, log_path=output / 'image.log',
                           extra_env={'PERLICA_VFS_KEY_BASE64': encoded})
    if code or 'delta' not in summary or summary.get('failures'):
        raise AkeToolError('图片解析进程未正常完成')
    files = [p.relative_to(textures).as_posix() for p in textures.rglob('*.png')]
    validate_delta_outputs(output / 'assets.delta.map', summary['delta'], files)
    images.save(output)
    return {'written': len(files), 'warnings': summary.get('warnings', 0),
            'skipped_bundles': summary.get('skippedBundles', 0)}


def export_view(resources, kind, output, pattern, runtime):
    from ake_tool.json_unpacker import run_globalbuff_export, run_json_export

    updater = resources.updater
    root = resources.stage / 'VFS'
    encoded = base64.b64encode(resources.key).decode('ascii')
    if kind == 'json':
        # The desktop host looks for a SQLite cache beside VFS. Keep just this cache
        # across runs. The workspace lock excludes concurrent users of the database.
        saved = updater.root / '.ake-cache' / 'json.sqlite3'
        active = resources.stage / '.ake-cache' / saved.name
        if is_linked_file(saved):
            raise ValidationError('Json 缓存不能是链接')
        if saved.is_file():
            active.parent.mkdir(parents=True, exist_ok=True)
            os.replace(saved, active)
        try:
            report = run_json_export(resources.stage, output, runtime, updater.token, updater.emit)
        finally:
            if active.is_file() and not any(active.parent.glob('json.sqlite3-*')):
                saved.parent.mkdir(parents=True, exist_ok=True)
                os.replace(active, saved)
        _atomic_json(output / 'stream-report.json', report)
        return {'written': report['written'], 'failed': len(report['failed']),
                'unsupported': len(report.get('unsupported', [])), 'reused_json': report['reused']}
    if kind == 'globalbuff':
        report = run_globalbuff_export(root, output, runtime, updater.token, updater.emit, key=encoded)
        _atomic_json(output / 'stream-report.json', report)
        return {'written': report['selected']}
    if kind == 'prefab':
        return _prefabs(root, output, pattern, updater)
    return _images(root, output, runtime, pattern, encoded, updater, resources.images)
