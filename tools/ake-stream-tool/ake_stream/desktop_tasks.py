"""Local desktop jobs. A batch observes one official version, including both resource parts."""
from dataclasses import dataclass, field, replace
from pathlib import Path
from threading import Event
from time import monotonic

from PyQt6.QtCore import QThread, pyqtSignal

from ake_tool.config import AppConfig
from ake_tool.errors import CancelledError, ValidationError
from ake_tool.hotfix_api import HotfixClient
from ake_tool.models import CancellationToken
from ake_tool.vfs_update import identity

from . import history, session, publication

PROFILES = {
    'table': 'TableCfg', 'image': '图片解析', 'image_full': '图片解析（完整）',
}


@dataclass(frozen=True)
class Options:
    work: Path
    baseline: Path | None = None
    concurrency: int = 6
    strict: bool = False
    patterns: dict = field(default_factory=dict)
    manual: tuple | None = None
    interval: int = 60
    catch_up: bool = False
    keep: int = 3
    auto_clean: bool = False
    release: AppConfig | None = None
    steps: tuple = ()
    config: AppConfig | None = None


def query_version(manual, config=None):
    client = HotfixClient(timeout=config.request_timeout, appcode=config.appcode) if config else HotfixClient()
    try:
        if not manual:
            return client.get_latest()
        info = client.get_for_version(*manual)
        # get_for_version supplies a manual:// marker. Runtime downloads need the
        # Windows per-file URL for that exact Seed, even when no local VFS exists.
        seed = info.seed
        source = (f'https://beyond.hycdn.cn/{client.appcode}/{seed.game_version}/update/1/1/'
                  f'Windows/{seed.seed_version}_{seed.rand_str}/files')
        return replace(info, seed=replace(seed, package_path=source))
    finally:
        client.session.close()


def completed(options, version):
    done = set()
    for job in history.scan(options.work):
        if job.complete and job.result['version'] == version:
            pattern = options.patterns.get(job.profile)
            if pattern is None or job.result.get('filter_id') == history.filter_id(pattern):
                done.add(job.profile)
    return done


class SettingsTask(QThread):
    def __init__(self, config, startup):
        super().__init__()
        self.config = config
        self.startup = startup

    def run(self):
        from ake_tool.tool_cloud import refresh
        refresh(self.config)


class CloudTask(QThread):
    loaded = pyqtSignal(object)
    status = pyqtSignal(str)

    def __init__(self, config, profile=None):
        super().__init__()
        self.config = config
        self.profile = profile

    def run(self):
        from ake_tool.image_config_cloud import CloudImageConfigLoader
        from ake_tool.image_paths import IMAGE_PROFILES
        from ake_tool.release import ReleaseManager
        try:
            if self.profile:
                manager = ReleaseManager(self.config, CancellationToken(), lambda e: self.status.emit(e.message))
                try:
                    manager.sync_image_parsing_config(self.profile, self.config.image_config(self.profile))
                    self.status.emit('图片配置同步成功')
                finally:
                    manager.client.session.close()
            else:
                local = {p: self.config.image_config(p) for p in IMAGE_PROFILES}
                loader = CloudImageConfigLoader(self.config.request_timeout, retries=self.config.retries)
                self.loaded.emit(loader.load(local))
        except Exception as exc:
            self.status.emit(f'云端配置操作失败 · {exc}')


class Worker(QThread):
    checked = pyqtSignal(object)
    step = pyqtSignal(str, str)
    message = pyqtSignal(str, str)
    stage = pyqtSignal(str, str)
    progress = pyqtSignal(str, object)
    result = pyqtSignal(str, object)
    summary = pyqtSignal(str)

    def __init__(self, options, action, profiles=(), allowed=None):
        super().__init__()
        self.options = options
        self.action = action
        if any(name not in PROFILES for name in profiles):
            raise ValidationError('流式工具目前仅开放 TableCfg 和图片')
        self.profiles = tuple(profiles)
        self.allowed = allowed
        self.stop = Event()
        self.token = CancellationToken()
        self.baseline_version = None
        self.first_check = True

    def cancel(self):
        self.stop.set()
        self.token.cancel()

    def _next_token(self):
        # A failed session cancels its own decoder pool. Do not cancel sibling jobs.
        self.token = CancellationToken()
        if self.stop.is_set():
            raise CancelledError('任务已取消')
        return self.token

    def run(self):
        try:
            if self.action == 'clean':
                n = self._clean(self.allowed)
                self.summary.emit(f'已清理 {n} 项历史任务')
                return
            while not self.stop.is_set():
                try:
                    text = self.cycle()
                except CancelledError:
                    break
                except Exception as exc:
                    text = f'任务失败 · {exc}'
                if self.action != 'watch':
                    self.summary.emit(text)
                    return
                self.summary.emit(f'{text} · {self.options.interval} 秒后再次检查')
                self.stop.wait(self.options.interval)
        except CancelledError:
            pass
        except Exception as exc:
            self.summary.emit(f'任务失败 · {exc}')
            return
        self.summary.emit('已停止监听' if self.action == 'watch' else '任务已取消')

    def _clean(self, allowed=None):
        return history.prune(self.options.work, self.options.keep, self._next_token(),
                             lambda text: self.message.emit('', text), allowed)

    def cycle(self):
        opts = self.options
        watching = self.action == 'watch'
        if 'check' in opts.steps:
            self.step.emit('check', '执行中')
        self.message.emit('', '正在检查 Seed 与 Hotfix…')
        manual = None if watching else opts.manual
        latest = query_version(manual, opts.config) if opts.config else query_version(manual)
        self._next_token()
        version = identity(latest)
        if not version['hotfixVersion']:
            raise ValueError('官方 Hotfix 版本为空')
        self.checked.emit(version)
        if 'check' in opts.steps:
            self.step.emit('check', '已完成')
        if self.action == 'check':
            return '版本检查完成'
        todo = self.profiles
        if watching:
            if self.first_check and not opts.catch_up:
                self.baseline_version = version
                self.first_check = False
                return '已记录当前版本，等待下次更新'
            if version == self.baseline_version:
                return '版本无变化'
            self.baseline_version = None
            done = completed(opts, version)
            if opts.release and 'table' in self.profiles:
                if publication.finished(opts.release, version, 'upload' in opts.steps):
                    done.add('table')
                else:
                    done.discard('table')
            todo = [p for p in self.profiles if p not in done]
            if not todo:
                return '所选模块已是当前版本'

        success, errors = 0, []
        for profile in todo:
            token = self._next_token()
            self.stage.emit(profile, '执行中')
            try:
                outcome = self._execute(profile, latest, token)
            except CancelledError:
                raise
            except Exception as exc:
                errors.append(PROFILES[profile])
                self.stage.emit(profile, '失败')
                self.message.emit(profile, f'失败 · {exc}')
                continue
            self.result.emit(profile, outcome)
            if outcome['partial']:
                errors.append(PROFILES[profile])
                self.stage.emit(profile, '部分完成')
            else:
                success += 1
                self.stage.emit(profile, '已完成')
        if success and opts.auto_clean:
            try:
                self._clean()
            except CancelledError:
                raise
            except Exception as exc:
                self.message.emit('', f'自动清理失败 · {exc}')
        text = f'完成 {success}/{len(todo)} 项'
        if errors:
            text += ' · 未完成 ' + '、'.join(errors)
        return text

    def _execute(self, profile, latest, token):
        opts = self.options
        last = 0.0

        def forward(event):
            nonlocal last
            now = monotonic()
            if event.total and event.current < event.total and event.level == 'info' and now - last < 0.1:
                return
            if event.total:
                last = now
            self.progress.emit(profile, event)

        def extract():
            return session.run('image' if profile == 'image_full' else profile, opts.work,
                               latest=latest, profile=profile, baseline=opts.baseline, token=token, config=opts.config,
                               concurrency=opts.concurrency, pattern=opts.patterns.get(profile),
                               strict_ranges=opts.strict, export=self.action != 'prepare', progress=forward)

        if profile != 'table' or not opts.steps:
            return extract()
        watching = self.action == 'watch'
        result = None
        if watching or 'export' not in opts.steps:
            result = publication.find_export(opts.work, identity(latest))
        if result:
            self.message.emit('table', '复用本版完整导出')
            self.step.emit('export', '已复用')
        elif 'export' in opts.steps:
            self.step.emit('export', '执行中')
            result = extract()
            self.step.emit('export', '已完成' if not result['partial'] else '部分完成')
        else:
            raise ValidationError('没有该版本的完整导出，请先执行流式解包')
        if not result['partial'] and ('publish' in opts.steps or 'upload' in opts.steps):
            publication.publish(opts.release, latest, result, opts.steps, token, forward,
                                self.step.emit, resume=watching)
        return result
