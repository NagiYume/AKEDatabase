"""History is derived from published job folders. Never follow a receipt as a deletion target."""
from collections import Counter
from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
import re
import shutil

from ake_tool.errors import ValidationError
from ake_tool.file_copy import is_directory_link, is_linked_file
from ake_tool.vfs_update import lock_work_vfs

JOB = re.compile(r'(table|image|prefab|globalbuff|json)-([0-9a-f]{24})-[0-9a-f]{12}')
KINDS = ('table', 'image', 'prefab', 'globalbuff', 'json')


def filter_id(pattern):
    return hashlib.sha256((pattern or '').encode()).hexdigest()


def check_root(work):
    if work.name != 'ake-stream' or work.resolve() != work or is_directory_link(work):
        raise ValidationError('请指定独立的流式工作目录，不能使用目录链接')
    for name in ('inputs', 'exports', 'history'):
        folder = work / name
        if is_directory_link(folder) or folder.resolve() != folder:
            raise ValidationError(f'拒绝访问链接目录 {folder}')


def read_record(path):
    if not path.is_file() or is_linked_file(path):
        return {}
    try:
        data = json.loads(path.read_bytes())
        if isinstance(data, dict) and isinstance(data.get('version'), dict) and isinstance(data.get('counts'), dict):
            return data
    except (ValueError, OSError):
        pass
    return {}


@dataclass(frozen=True)
class Job:
    folder: Path
    profile: str
    mode: str
    modified: float
    result: dict
    pinned: bool

    @property
    def output(self):
        if self.mode == 'prepare':
            return self.folder / 'VFS'
        return self.folder / 'TableCfg' if self.profile == 'table' else self.folder

    @property
    def complete(self):
        return (self.mode == 'export' and self.result.get('partial') is False
                and self.output.is_dir() and not is_directory_link(self.output))


def scan(work):
    check_root(work)
    if not work.is_dir():
        return []
    current = {}
    for kind in KINDS:
        for suffix in ('.json', '.partial.json', '.inputs.json'):
            path = work / (kind + suffix)
            data = read_record(path)
            if path.exists() and not data.get('output'):
                raise ValidationError(f'无法确认当前任务，已暂停历史清理。请检查 {path.name}')
            if data:
                current[Path(data['output'])] = data
    jobs = []
    for name, mode in [('exports', 'export'), ('inputs', 'prepare')]:
        parent = work / name
        if not parent.is_dir():
            continue
        for folder in parent.iterdir():
            match = JOB.fullmatch(folder.name)
            if not match or is_directory_link(folder) or not folder.is_dir() or folder.resolve() != folder:
                continue
            kind, generation = match.groups()
            output = folder / 'VFS' if mode == 'prepare' else folder / 'TableCfg' if kind == 'table' else folder
            receipt = work / 'history' / (folder.name + '.json')
            data = read_record(receipt) or current.get(output, {})
            if data and (data.get('kind') != kind or data.get('generation') != generation
                         or data.get('mode') != mode or data.get('output') != str(output)):
                continue
            profile = 'image_full' if kind == 'image' and data.get('profile') == 'image_full' else kind
            modified = (receipt if receipt.is_file() else folder).stat().st_mtime
            jobs.append(Job(folder, profile, mode, modified, data, output in current))
    return sorted(jobs, key=lambda item: (item.modified, item.folder.name), reverse=True)


def expired(jobs, keep):
    if keep < 1:
        raise ValidationError('每类任务至少保留一份')
    seen, successful, candidates = Counter(), set(), set()
    for job in jobs:
        key = (job.profile, job.mode)
        seen[key] += 1
        latest_good = job.complete and key not in successful
        if latest_good:
            successful.add(key)
        if seen[key] > keep and not latest_good and not job.pinned:
            candidates.add(job.folder)
    return candidates


def prune(work, keep, token, report, allowed=None):
    """Rebuild the plan under the same lock as the CLI, limiting manual cleanup to the preview."""
    check_root(work)
    if not work.is_dir():
        return 0
    if is_linked_file(work / '.vfs-update.lock'):
        raise ValidationError('工作区锁不能使用链接')
    with lock_work_vfs(work):
        candidates = expired(scan(work), keep)
        if allowed is not None:
            candidates.intersection_update(allowed)
        for folder in sorted(candidates):
            token.raise_if_cancelled()
            if is_directory_link(folder) or folder.resolve() != folder:
                raise ValidationError(f'任务目录已变化 {folder.name}')
            shutil.rmtree(folder)
            (work / 'history' / (folder.name + '.json')).unlink(missing_ok=True)
            report(f'已清理 {folder.name}')
    return len(candidates)
