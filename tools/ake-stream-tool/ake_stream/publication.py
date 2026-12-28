"""Release only the complete, version-bound TableCfg output of a stream job."""
from dataclasses import replace
import json
from pathlib import Path
import re

from ake_tool.errors import ValidationError
from ake_tool.file_copy import assert_no_linked_files, is_directory_link, is_linked_file
from ake_tool.file_facts import file_digest
from ake_tool.models import ProgressEvent
from ake_tool.pipeline import Pipeline
from ake_tool.release import ReleaseManager, resolve_r2_versions
from ake_tool.vfs_update import _atomic_json, identity, lock_work_vfs

from . import history
from .tables import table_signature

STEPS = {'check': '检查版本', 'export': '流式解包', 'publish': '发布到 public', 'upload': '上传到 R2'}


def target(config):
    return config.public_root / 'TableCfg'


def check_config(config, upload):
    root = Path(config.public_dir).expanduser().absolute()
    if (not config.public_dir.strip() or root == Path(root.anchor) or root.resolve() != root
            or is_directory_link(root) or root.name.casefold() == 'tablecfg'
            or root == config.work_root or config.work_root in root.parents
            or root in config.work_root.parents):
        raise ValidationError('请选择独立的 public 根目录，不能使用目录链接或直接选择 TableCfg')
    if upload and (not re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.-]*', config.r2_remote)
                   or not re.fullmatch(r'[a-z0-9][a-z0-9-]{1,61}[a-z0-9]', config.r2_bucket)):
        raise ValidationError('请检查 R2 远端名与存储桶名称')
    config.validate_transfer_concurrency()


def find_export(work, version):
    return next((job.result for job in history.scan(work) if job.profile == 'table' and job.complete
                 and job.result['version'] == version and job.result.get('table_signature')), None)


def receipt(config):
    path = config.work_root / 'table-release.json'
    if path.is_file() and not is_linked_file(path):
        try:
            data = json.loads(path.read_bytes())
            if isinstance(data, dict):
                return data
        except (ValueError, OSError):
            pass
    return {}


def finished(config, version, upload):
    record = receipt(config)
    return (record.get('version') == version and record.get('public') == str(target(config))
            and target(config).is_dir() and not is_directory_link(target(config))
            and (not upload or (record.get('remote') == f'{config.r2_remote}:{config.r2_bucket}'
                                and record.get('r2_published_latest') is True)))


def inventory(root, token):
    assert_no_linked_files(root, 'TableCfg')
    result = {}
    for path in root.rglob('*'):
        token.raise_if_cancelled()
        if path.is_file():
            if path.suffix != '.json':
                raise ValidationError(f'TableCfg 包含非表格文件 {path.name}')
            result[path.relative_to(root).as_posix()] = [path.stat().st_size, file_digest(path, token=token)]
    return result


def publish(config, latest, result, steps, token, progress, stage, resume=False):
    upload = 'upload' in steps
    check_config(config, upload)
    work = config.work_root
    history.check_root(work)
    if is_linked_file(work / '.vfs-update.lock') or is_directory_link(work / 'release-pending'):
        raise ValidationError('发布状态目录或工作锁不能使用链接')
    with lock_work_vfs(work):
        version = identity(latest)
        source = Path(result['output'])
        if (result.get('version') != version or result.get('kind') != 'table' or result.get('partial') is not False
                or result.get('mode') != 'export' or source.parent.parent != work / 'exports'
                or source.name != 'TableCfg' or source.resolve() != source or not source.is_dir()
                or not history.JOB.fullmatch(source.parent.name)):
            raise ValidationError('无法匹配该版本的完整 TableCfg 导出，请先流式解包')
        files = inventory(source, token)
        signature = table_signature(files)
        if (not files or signature != result.get('table_signature') or len(files) != result['counts'].get('tables')
                or len(files) != result['counts'].get('written')):
            raise ValidationError('TableCfg 导出文件已变化或不完整，请重新解包')
        destination = target(config)
        if destination.is_file() or is_directory_link(destination):
            raise ValidationError('TableCfg 发布目标必须为独立目录')
        promote = not config.manual_version_enabled or config.manual_publish_latest
        plan = [f"TableCfg 全量 {len(files)} 张    Seed {version['seedVersion']}    Hotfix {version['hotfixVersion']}"]
        if 'publish' in steps:
            plan.append(f'同步至 {destination}，移除本版已不存在的表')
        if upload:
            game, main = resolve_r2_versions(latest)
            if game != version['seedVersion']:
                raise ValidationError('R2 游戏版本与流式任务的 Seed 不一致')
            remote = f'{config.r2_remote}:{config.r2_bucket}'
            plan.append(f'全量上传 {remote}/public/{game}/{main}/TableCfg')
            plan.append('发布后设为 latest' if promote else '保留已有 latest')
            plan.append('仅当本版为 latest 时同步 public/search/references.json 和资产索引')
        progress(ProgressEvent('publish', '\n'.join(plan)))
        token.raise_if_cancelled()
        marker = work / 'table-release.json'
        state = dict(version=version, public=str(destination), signature=signature)
        if 'publish' in steps:
            stage('publish', '执行中')
            already = (resume and finished(config, version, False) and receipt(config).get('signature') == signature
                       and inventory(destination, token) == files)
            if not already:
                pipeline = Pipeline(config, progress, token)
                try:
                    marker.unlink(missing_ok=True)
                    pipeline.publish_table_cfg(source)
                finally:
                    pipeline.client.session.close()
                _atomic_json(marker, state)
            else:
                progress(ProgressEvent('publish', 'public 已与完整导出一致，继续未完成的发布步骤'))
            stage('publish', '已完成')
        if not upload:
            return
        stage('upload', '执行中')
        if not finished(config, version, False) or inventory(destination, token) != files:
            raise ValidationError('public 与该版本的导出不一致，请先执行发布到 public')
        # Upload the verified snapshot so an unrelated writer to public cannot mix versions.
        manager = ReleaseManager(replace(config, public_dir=str(source.parent)), token, progress)
        try:
            expected = {name: dict(size=size, md5=md5, version=f'{game}@{main}')
                        for name, (size, md5) in files.items()}
            report = manager.upload_table_cfg(latest, publish_latest=promote, expected_files=expected)
            if promote and not report['r2_published_latest']:
                raise ValidationError('R2 版本已上传，latest 尚未指向本次版本')
            _atomic_json(marker, dict(state, remote=remote, **report))
            stage('upload', '已完成')
            from .extraction_index import sync_tables
            sync_tables(manager, work.parent, f'{game}@{main}', expected)
        finally:
            manager.client.session.close()
