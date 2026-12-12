"""Prepare one official release inside a private workspace. No publishing or service control."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from dataclasses import dataclass, replace
import base64
import hashlib
import json
from pathlib import Path
import re
import tempfile
import time
import uuid

from ake_tool.blc import NeedsRuntime, index_session
from ake_tool.config import AppConfig
from ake_tool.downloader import BLOCK_IDS, entries_for_blocks, safe_target
from ake_tool.errors import ValidationError
from ake_tool.file_copy import assert_no_linked_files, is_directory_link, is_linked_file
from ake_tool.file_facts import file_digest
from ake_tool.hotfix_api import HotfixClient
from ake_tool.models import CancellationToken, ProgressCallback, ProgressEvent, null_progress
from ake_tool.tablecfg_parser import PC_KEY
from ake_tool.vfs_update import _atomic_json, identity, lock_work_vfs

from .acquisition import Resources
from .downloader import StreamDownloader
from .history import filter_id
from .tables import export_tables
from .views import prepare_view, selection


@dataclass
class StreamJob:
    root: Path
    client: HotfixClient
    downloader: StreamDownloader
    token: CancellationToken
    progress: ProgressCallback = null_progress
    config: AppConfig | None = None
    extraction: object = None

    def matches(self, path, entry):
        return (path.is_file() and not is_linked_file(path) and path.stat().st_size == entry.size
                and file_digest(path, 'md5', self.token) == entry.md5.lower())

    def emit(self, message):
        self.progress(ProgressEvent('stream', message))


def build_plan(client, latest, blocks, indexes, baseline, token):
    entries, parts = {}, {}
    for name in ('main', 'initial'):
        token.raise_if_cancelled()
        part = latest.hotfix.parts[name]
        _, data = client.download_index(part, indexes)
        for entry in entries_for_blocks(data, blocks):
            if (not re.fullmatch(r'VFS/[A-Fa-f0-9]{8}/[A-Fa-f0-9]+[.](blc|chk)', entry.name)
                    or not re.fullmatch('[a-fA-F0-9]{32}', entry.md5) or entry.size <= 0):
                raise ValidationError('官方文件索引格式不受支持')
            old = entries.get(entry.name)
            if old and (old.size, old.md5) != (entry.size, entry.md5):
                raise ValidationError(f'官方索引包含冲突记录 {entry.name}')
            entries[entry.name] = entry
            parts[entry.name] = part
    if len({name.casefold() for name in entries}) != len(entries):
        raise ValidationError('索引包含大小写冲突的路径')
    for block in blocks:
        group = BLOCK_IDS[block]
        if f'VFS/{group}/{group}.blc' not in entries:
            raise ValidationError(f'官方索引缺少 {block} 区块')
    sources = {}
    for name, entry in entries.items():
        source = safe_target(baseline, name[4:]) if baseline else None
        if source and source.is_file() and source.stat().st_size == entry.size:
            sources[name] = ('baseline', source)
        else:
            sources[name] = ('remote', None)
    return dict(latest=latest, entries=list(entries.values()), entry_parts=parts,
                sources=sources, baseline=baseline)


def _prepare(updater, latest, kind, pattern, baseline, workers, export, started, profile):
    work, token = updater.root, updater.token
    version = identity(latest)
    generation = hashlib.sha256(json.dumps(version, sort_keys=True).encode()).hexdigest()[:24]
    indexes = work / 'indexes' / generation
    if is_directory_link(indexes):
        raise ValidationError('拒绝链接的版本索引目录')
    assert_no_linked_files(indexes, '版本索引')
    runtime_job = None
    if kind == 'table':
        blocks = ('TableCfg',)
        export = True
    else:
        from ake_tool.image_assets import IMAGE_BLOCKS, JSON_BLOCKS, ImageAssetPipeline
        config = replace(updater.config or AppConfig(), image_work_dir=str(work))
        pipeline = ImageAssetPipeline(config, updater.progress, token, updater.client, updater.downloader)
        pattern = pattern or selection(config, kind, pipeline.image_config)
        if kind in ('image', 'prefab'):
            try:
                re.compile(pattern, re.IGNORECASE)
            except re.error as exc:
                raise ValidationError(f'容器路径正则无效 {exc}') from exc
        if kind != 'prefab':
            runtime_job = workers.submit(pipeline._prepare_runtime, latest, kind + '_prepare',
                                         include_unity_resources=kind == 'image' and export)
        blocks = JSON_BLOCKS if kind == 'json' else IMAGE_BLOCKS

    updater.emit('正在读取 main 和 initial 索引')
    plan = build_plan(updater.client, latest, blocks, indexes, baseline, token)
    with tempfile.TemporaryDirectory(dir=work, prefix='.job-') as directory:
        pending = Path(directory)
        inputs = pending / 'inputs'
        inputs.mkdir()
        resources = Resources(updater, plan, inputs, None)
        updater.emit('准备区块索引并检查本地缓存')
        resources.indexes()
        runtime = None
        if runtime_job is not None:
            runtime = runtime_job.result()
            encoded = pipeline._resolve_vfs_key(latest, runtime, kind + '_prepare')
            resources.key = base64.b64decode(encoded, validate=True)
        else:
            resources.key = PC_KEY
        prepared = time.monotonic()
        output = pending / 'output'
        output.mkdir()
        with index_session(inputs, work, updater.emit, probe=resources.probe, token=token), ExitStack() as stack:
            if updater.config or kind == 'image':
                from ake_stream.extraction_index import ExtractionIndex, version_id
                shared = updater.config or AppConfig(image_work_dir=str(work.parent))
                if shared.work_root / 'ake-stream' != work:
                    shared = replace(shared, image_work_dir=str(work.parent))
                updater.extraction = stack.enter_context(ExtractionIndex(
                    shared, token, updater.emit, version=version_id(latest),
                    online=hasattr(updater.config, '_cloud_status') or hasattr(updater.config, '_cloud_document')))
            if kind == 'image':
                from .image_delta import ImageDelta
                resources.images = ImageDelta(inputs, updater.extraction, latest, token)
            if kind == 'table':
                signature = export_tables(resources, output / 'TableCfg')
            else:
                try:
                    prepare_view(resources, kind, pattern)
                except NeedsRuntime:
                    if runtime is not None:
                        pipeline._resolve_vfs_key(latest, runtime, kind + '_prepare', describe_vfs=True)
                    raise
                if export:
                    from .exporters import export_view
                    updater.emit('准备完毕，开始解析并导出')
                    if not resources.images.changed:
                        _atomic_json(output / 'changed-containers.json', [])
                        resources.counts['written'] = 0
                        updater.emit('没有符合正则且发生变化的图片，跳过 AB 下载和解码')
                    else:
                        resources.counts.update(export_view(resources, kind, output, pattern, runtime))
            token.raise_if_cancelled()
            if updater.extraction and (resources.counts.get('failed') or resources.counts.get('skipped_bundles')):
                updater.extraction.pending.clear()
        token.raise_if_cancelled()
        counts = dict(resources.counts)
        counts.update(updater.downloader.stats)
        for name in ('index', 'range', 'full'):
            counts.setdefault(name + '_bytes', 0)
            counts.setdefault(name + '_requests', 0)
        for name in ('raw_hits', 'baseline_entries', 'downloaded_entries', 'fallbacks'):
            counts.setdefault(name, 0)
        counts['vfs_bytes'] = sum(counts.get(k + '_bytes', 0) for k in ('range', 'full', 'index'))
        counts['vfs_requests'] = sum(counts.get(k + '_requests', 0) for k in ('range', 'full', 'index'))
        folder = work / ('exports' if export else 'inputs')
        folder.mkdir(parents=True, exist_ok=True)
        dest = folder / f'{kind}-{generation}-{uuid.uuid4().hex[:12]}'
        (output if export else inputs).rename(dest)
        final = dest / 'TableCfg' if kind == 'table' else dest if export else dest / 'VFS'
        result = dict(kind=kind, version=version, generation=generation, output=str(final), counts=counts,
                      mode='export' if export else 'prepare', strict_ranges=updater.downloader.strict_ranges,
                      partial=bool(counts.get('failed') or counts.get('skipped_bundles')),
                      metadata_seconds=round(prepared - started, 3),
                      seconds=round(time.monotonic() - started, 3))
    if kind == 'table':
        result['table_signature'] = signature
    token.raise_if_cancelled()
    # A partial decoder report must not invalidate the last successful complete job.
    suffix = '.partial.json' if result['partial'] else '.json' if export else '.inputs.json'
    _atomic_json(work / 'history' / (dest.name + '.json'),
                 dict(result, profile=profile or kind, filter_id=filter_id(pattern)))
    _atomic_json(work / (kind + suffix), result)
    return result


def run(kind, work: Path, *, baseline=None, pattern=None, concurrency=6, token=None,
        progress=null_progress, strict_ranges=False, export=False, latest=None, profile=None, config=None):
    if kind not in ('table', 'image'):
        raise ValidationError('流式工具目前仅开放 TableCfg 和图片')
    if pattern is not None and (kind != 'image' or not pattern.strip()):
        raise ValidationError('仅图片支持非空路径正则')
    work = work.expanduser().absolute()
    if work.resolve() != work or is_directory_link(work):
        raise ValidationError('流式工作目录不能使用目录链接')
    work = work.resolve()
    if baseline is not None:
        baseline = baseline.expanduser().absolute()
        if is_directory_link(baseline):
            raise ValidationError('历史 VFS 不能使用目录链接')
        baseline = baseline.resolve()
        if (not baseline.is_dir() or baseline.name.casefold() != 'vfs'
                or baseline == work or baseline in work.parents or work in baseline.parents):
            raise ValidationError('基线应为独立的只读 VFS 目录')
        assert_no_linked_files(baseline, '只读 VFS')
    work.mkdir(parents=True, exist_ok=True)
    for folder in ('objects', 'blc', 'indexes', 'inputs', 'exports', 'history', '.ake-cache', 'il2cpp-host-runtime'):
        if is_directory_link(work / folder):
            raise ValidationError(f'拒绝链接的工作目录 {folder}')
    token = token or CancellationToken()
    client = HotfixClient(timeout=config.request_timeout, appcode=config.appcode) if config else HotfixClient()
    try:
        network = dict(timeout=config.request_timeout, retries=config.retries) if config else {}
        manager = StreamDownloader(concurrency=concurrency, session=client.session, strict_ranges=True, **network)
        with lock_work_vfs(work), ThreadPoolExecutor(max_workers=1, thread_name_prefix='stream-runtime') as pool:
            updater = StreamJob(work, client, manager, token, progress, config)
            try:
                started = time.monotonic()
                token.raise_if_cancelled()
                target = latest if latest is not None else client.get_latest()
                return _prepare(updater, target, kind, pattern, baseline, pool, export, started, profile)
            except BaseException:
                token.cancel()
                raise
    finally:
        client.session.close()
