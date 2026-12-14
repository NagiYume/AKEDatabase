"""PyQt6 desktop entry point with background cloud configuration loading."""
from dataclasses import replace
from datetime import datetime
from pathlib import Path
import re
import sys

from PyQt6.QtCore import Qt, QUrl, QTimer
from PyQt6.QtGui import QDesktopServices, QFont
from PyQt6.QtWidgets import (QAbstractItemView, QApplication, QCheckBox, QFileDialog, QFrame,
                             QGridLayout, QGroupBox, QLineEdit, QMainWindow, QMessageBox,
                             QScrollArea, QSpinBox, QTabWidget, QTableWidgetItem, QVBoxLayout, QWidget)

from ake_tool.config import AppConfig, CONFIG_FILE, load_config, save_config
from ake_tool.image_paths import ImageParsingConfig
from ake_tool.desktop_ui import DESKTOP_STYLE
from ake_tool.errors import ValidationError

from . import history, publication
from .desktop_tasks import CloudTask, Options, PROFILES, SettingsTask, Worker
from .widgets import DEFAULTS, FilterBox, Monitor, VersionBox, button, grid_table, label, row, size_text

IMAGE_KEYS = {'image': 'standard', 'image_full': 'full'}
DESCRIPTIONS = {
    'image': '只导出标准正则命中且有变化的图片，保留已有图片。',
    'image_full': '仅处理完整正则命中且发生变化的图片，按需获取 AB 及依赖区间。',
}


def spin(low, high, value, unit=''):
    control = QSpinBox()
    control.setRange(low, high)
    control.setValue(value)
    control.setSuffix(unit)
    return control


def selection(boxes):
    return [key for key, box in boxes.items() if box.isChecked()]


class MainWindow(QMainWindow):
    def __init__(self, config_file=CONFIG_FILE):
        super().__init__()
        self.config_file = config_file
        self.cloud_labels, self.cloud_thread = {}, None
        self.worker = None
        self.owner = ''
        self.closing = False
        self.locked, self.cancels, self.versions = [], {}, {}
        self.filters, self.monitors, self.cards, self.pages = {}, {}, {}, {}
        self.paths = {}
        self.jobs, self.candidates = [], set()
        self.setWindowTitle('AKE Stream Tool')
        self.resize(1240, 880)
        self.setMinimumSize(980, 680)
        self.tabs = QTabWidget()
        self.tabs.setDocumentMode(True)
        self.setCentralWidget(self.tabs)
        self._manual_page()
        self._watch_page()
        for profile in DESCRIPTIONS:
            self._module_page(profile)
        self._history_page()
        self._settings_page()
        self.setStyleSheet(DESKTOP_STYLE + """
            QTabBar::tab { padding: 9px 16px; min-width: 80px; }
            QTabBar::tab:disabled { color: #94a3b8; }
            QPushButton:disabled { color: #94a3b8; background: #f1f5f9; border-color: #dce3ee; }
            QLabel#outputPath { color: #475569; }
        """)
        self._busy(False)
        self._source_changed()
        self.tabs.currentChanged.connect(self._tab_changed)
        self.keep.valueChanged.connect(self.refresh)
        self.parent_path.editingFinished.connect(self.refresh)
        self.cloud_read.clicked.connect(self._toggle_cloud)
        self._load(startup=True)

    def _page(self, key, title, subtitle, heading=None):
        scroll = QScrollArea()
        scroll.setFrameShape(QFrame.Shape.NoFrame)
        scroll.setWidgetResizable(True)
        page = QWidget()
        scroll.setWidget(page)
        self.pages[key] = self.tabs.addTab(scroll, title)
        layout = QVBoxLayout(page)
        layout.setContentsMargins(22, 16, 22, 18)
        layout.setSpacing(10)
        layout.addWidget(label(heading or title, 'pageTitle'))
        layout.addWidget(label(subtitle, 'subtitle', True))
        return layout

    def _action(self, text, callback, primary=False):
        control = button(text, callback, 'primaryButton' if primary else 'secondaryButton')
        self.locked.append(control)
        return control

    def _cancel(self, key, text='取消'):
        control = button(text, self.cancel, 'dangerButton')
        self.cancels[key] = control
        return control

    def _version(self, key, layout, title):
        box = VersionBox(title)
        layout.addWidget(box)
        self.versions[key] = box

    def _manual_page(self):
        layout = self._page('manual', '手动更新', '按需获取缺失片段，导出本版全量表，发布到 public 和 R2。', 'TableCfg 手动更新')
        group = QGroupBox('数据版本来源')
        body = QVBoxLayout(group)
        self.manual = QCheckBox('手动指定游戏版本')
        self.seed = QLineEdit()
        self.seed.setPlaceholderText('例如 1.2.5')
        self.rand = QLineEdit()
        self.rand.setPlaceholderText('对应版本的 rand_str')
        body.addLayout(row(self.manual, label('游戏版本'), self.seed, label('rand_str'), self.rand))
        self.promote = QCheckBox('指定版本上传后设为 R2 latest')
        body.addLayout(row(self.promote, label('其他解析页使用官方最新版。指定历史版本默认保留已有 latest。', 'pathHint'), None))
        self.manual.toggled.connect(self._source_changed)
        self.seed.textChanged.connect(self._source_changed)
        self.locked.append(group)
        layout.addWidget(group)
        self._version('manual', layout, '版本状态')
        scope = QGroupBox('TableCfg 流程 · 可勾选组合运行，也可单步执行')
        grid = QGridLayout(scope)
        self.steps = {}
        for i, (key, name) in enumerate(publication.STEPS.items()):
            card = QFrame()
            card.setObjectName('stepCard')
            box = QVBoxLayout(card)
            check = QCheckBox(f'{i + 1}. {name}')
            check.setChecked(True)
            self.steps[key] = check
            self.locked.append(check)
            self.cards[key] = label('待运行', 'stepStatus')
            box.addWidget(check)
            box.addWidget(self.cards[key])
            box.addWidget(self._action('单步执行', lambda k=key: self.run_table([k])))
            grid.addWidget(card, 0, i)
        self.destination_hint = label('', 'pathHint', True)
        grid.addWidget(self.destination_hint, 1, 0, 1, 4)
        layout.addWidget(scope)
        self.check_button = self._action('检查版本', lambda: self.run_table(['check']))
        self.selected_button = self._action('运行勾选步骤', lambda: self.run_table(selection(self.steps)))
        self.all_button = self._action('一键运行全部', lambda: self.run_table(list(publication.STEPS)), True)
        layout.addLayout(row(self.check_button, self.all_button, self.selected_button, self._cancel('manual'), None,
                             button('打开表格输出', lambda: self.open_output('table')),
                             button('打开 public', lambda: self._open(Path(self.public.text()) / 'TableCfg')),
                             button('打开工作目录', self.open_work)))
        self.monitors['manual'] = Monitor(layout, '实时日志')

    def run_table(self, steps):
        if not steps:
            QMessageBox.information(self, '未选择步骤', '请至少勾选一个 TableCfg 步骤。')
            return
        self.start('check' if steps == ['check'] else 'export', ['table'], 'manual', steps=tuple(steps))

    def _watch_page(self):
        layout = self._page('watch', '自动监听', '窗口运行期间定时查询官方版本。TableCfg 发布到 public，可同时上传 R2。其他模块保留本地导出，未完成项下一轮重试。')
        self._version('watch', layout, '监听状态')
        group = QGroupBox('监听设置')
        body = QVBoxLayout(group)
        self.interval = spin(1, 86400, 60, ' 秒')
        self.catch_up = QCheckBox('启动时补齐当前版本')
        body.addLayout(row(label('检查间隔'), self.interval, self.catch_up, None))
        self.watched = {k: QCheckBox(name) for k, name in PROFILES.items()}
        self.watched['table'].setChecked(True)
        choices = QGridLayout()
        for i, item in enumerate(self.watched.values()):
            choices.addWidget(item, i // 3, i % 3)
        body.addLayout(choices)
        self.watch_upload = QCheckBox('TableCfg 发布到 public 后全量上传 R2 并设为 latest')
        self.watch_upload.setChecked(True)
        self.watched['table'].toggled.connect(self.watch_upload.setEnabled)
        body.addWidget(self.watch_upload)
        self.watch_destinations = label('', 'pathHint', True)
        body.addWidget(self.watch_destinations)
        body.addWidget(label('默认先记录当前版本，发生变化时开始处理。勾选补齐后，启动时也会导出没有匹配完成记录的模块。图片使用对应页面的筛选条件。', 'pathHint', True))
        layout.addWidget(group)
        self.locked.append(group)
        self.watch_start = self._action('开始监听', lambda: self.start('watch', selection(self.watched), 'watch'), True)
        self.watch_stop = self._cancel('watch', '停止监听')
        layout.addLayout(row(self.watch_start, self.watch_stop, None, button('打开工作目录', self.open_work)))
        self.monitors['watch'] = Monitor(layout, '监听日志')

    def _module_page(self, profile):
        name = PROFILES[profile]
        layout = self._page(profile, name, DESCRIPTIONS[profile])
        layout.addWidget(label('版本来源  官方最新版', 'pathHint'))
        self._version(profile, layout, '资源版本')
        if profile in DEFAULTS:
            panel = self.filters[profile] = FilterBox(profile)
            self.locked.append(panel)
            layout.addWidget(panel)
            if profile in IMAGE_KEYS:
                self.cloud_labels[profile] = label('', 'pathHint', True)
                layout.addLayout(row(self.cloud_labels[profile], None, self._action('读取云端配置', self._cloud),
                                     self._action('同步此配置到云端', lambda: self._cloud(profile))))
        flow = QGroupBox('任务流程')
        box = QVBoxLayout(flow)
        box.addWidget(label('“准备输入”仅保留选中资源所需的稀疏 VFS。直接导出会自动获取所需片段，并在结束后移除临时输入。', 'pathHint', True))
        box.addLayout(row(self._action('检查版本', lambda: self.start('check', [], profile)),
                          self._action('仅准备输入', lambda: self.start('prepare', [profile], profile)),
                          self._action('一键解析并导出', lambda: self.start('export', [profile], profile), True),
                          self._cancel(profile), None, button('打开解析输出', lambda: self.open_output(profile)),
                          button('打开输入', lambda: self.open_output(profile, 'prepare'))))
        self.paths[profile] = label('尚无导出记录', 'outputPath', True)
        self.paths[profile].setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)
        box.addWidget(self.paths[profile])
        layout.addWidget(flow)
        self.monitors[profile] = Monitor(layout, name + '日志')

    def _history_page(self):
        layout = self._page('history', '历史任务', '按模块分别保留最近的导出和准备任务。当前记录和每个模块最近一次完整导出始终受保护。')
        group = QGroupBox('清理策略')
        body = QVBoxLayout(group)
        self.keep = spin(1, 999, 3, ' 次')
        self.auto_clean = QCheckBox('任务成功后自动清理超出保留数量的历史目录')
        body.addLayout(row(label('每类保留最近'), self.keep, self.auto_clean, None))
        body.addWidget(label('仅清理当前工作区的 exports 和 inputs 任务目录及对应记录。保留正文、解析结果缓存、索引和运行时。', 'pathHint', True))
        self.locked.append(group)
        layout.addWidget(group)
        self.history_info = label('', 'statusLabel', True)
        layout.addWidget(self.history_info)
        self.table = grid_table(['时间', '模块', '类型', 'Hotfix', 'VFS 流量', '用时', '清理计划', '任务目录'])
        self.table.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
        self.table.setSelectionMode(QAbstractItemView.SelectionMode.SingleSelection)
        self.table.setMinimumHeight(196)
        self.table.cellDoubleClicked.connect(lambda *_: self.open_selected())
        layout.addWidget(self.table, 2)
        self.clean_button = button('清理历史任务', self.confirm_clean, 'dangerButton')
        layout.addLayout(row(button('刷新列表', self.refresh), button('打开选中目录', self.open_selected),
                             self.clean_button, self._cancel('history'), None, self._action('保存配置', self.save)))
        self.monitors['history'] = Monitor(layout, '清理日志')

    def _settings_page(self):
        layout = self._page('settings', '工具配置', '与 AKEDataTool 共用工作根目录和配置文件。流式历史及稀疏输入单独存放。')
        group = QGroupBox('任务配置')
        body = QVBoxLayout(group)
        self.parent_path = QLineEdit(str(AppConfig().work_root))
        self.shared_status = label('', 'pathHint', True)
        body.addLayout(row(self.shared_status, None, self._action('同步共享设置到云端', self._sync_settings)))
        body.addWidget(label(f'云端  tool-config.json    ·    本机路径与离线缓存  {self.config_file}', 'pathHint', True))
        self.enable_r2 = QCheckBox('启用 R2')
        self.cloud_read = QCheckBox('启动时读取云端图片配置')
        self.cloud_message = label('使用共享本地配置', 'pathHint', True)
        body.addLayout(row(self.enable_r2, self.cloud_read, None, self._action('重新读取共享设置', self._load),
                           self._action('读取云端配置', self._cloud)))
        body.addWidget(self.cloud_message)
        self.base = QLineEdit()
        self.base.setPlaceholderText('可留空，或选择独立的历史 VFS 目录')
        for name, field in [('共享工作目录', self.parent_path), ('只读 VFS', self.base)]:
            field.setClearButtonEnabled(True)
            body.addLayout(row(label(name), field, button('浏览…', lambda item=field: self.browse(item))))
        self.work_hint = label('', 'pathHint', True)
        body.addWidget(self.work_hint)
        self.parent_path.textChanged.connect(self._work_hint)
        self._work_hint()
        self.concurrency = spin(1, 64, 6)
        self.strict = QCheckBox('仅下载必要区间')
        self.strict.setChecked(True)
        self.strict.setEnabled(False)
        body.addLayout(row(label('下载并发'), self.concurrency, self.strict, None))
        body.addWidget(label('严格模式只请求缺失条目覆盖的 CHK 区间。服务器不支持区间时停止该项。不合并间隙，不回退整包。', 'pathHint', True))
        self.locked.append(group)
        layout.addWidget(group)
        defaults = AppConfig()
        release = QGroupBox('TableCfg 发布 · public 与 Cloudflare R2')
        panel = QVBoxLayout(release)
        self.public = QLineEdit(defaults.public_dir)
        self.rclone = QLineEdit(defaults.rclone_path)
        self.remote = QLineEdit(defaults.r2_remote)
        self.bucket = QLineEdit(defaults.r2_bucket)
        self.transfers = spin(1, 64, defaults.upload_concurrency)
        panel.addLayout(row(label('public 根目录'), self.public, button('浏览…', lambda: self.browse(self.public))))
        panel.addLayout(row(label('rclone 程序'), self.rclone, button('浏览…', self.choose_rclone)))
        panel.addLayout(row(label('远端名'), self.remote, label('Bucket'), self.bucket, label('上传并发'), self.transfers))
        panel.addWidget(label('使用已有的 rclone 远端配置。每个热更版本对应一份完整 TableCfg，并同步资产索引和 manifest。', 'pathHint', True))
        self.locked.append(release)
        layout.addWidget(release)
        for field in (self.public, self.remote, self.bucket):
            field.textChanged.connect(self._destinations)
        self._destinations()
        scope = QGroupBox('本地数据')
        body = QVBoxLayout(scope)
        body.addWidget(label('exports 保存解析结果，inputs 保存按需准备的稀疏文件。工作区内的 objects、blc 和 .ake-cache 用于跨版本复用。', '', True))
        body.addWidget(label('云端共用并发、超时、重试、监听间隔、图片解析参数和严格区间设置。目录、凭据和执行开关仅保存在本机。', 'pathHint', True))
        layout.addWidget(scope)
        layout.addLayout(row(self._action('保存配置', self.save, True), button('打开工作目录', self.open_work),
                             button('管理历史任务', lambda: self.tabs.setCurrentIndex(self.pages['history'])), None))
        layout.addStretch()

    def choose_rclone(self):
        path, _ = QFileDialog.getOpenFileName(self, '选择 rclone 可执行文件', self.rclone.text())
        if path:
            self.rclone.setText(path)

    def _destinations(self):
        self.destination_hint.setText(f'本地  {Path(self.public.text()) / "TableCfg"}\n'
                                      f'R2  {self.remote.text()}:{self.bucket.text()}/public/<游戏版本>/<main.version>/TableCfg')
        self.watch_destinations.setText(self.destination_hint.text())

    def _work_hint(self):
        self.work_hint.setText('实际工作区  ' + str(Path(self.parent_path.text().strip()) / 'ake-stream'))

    def _source_changed(self):
        manual = self.manual.isChecked()
        self.promote.setEnabled(manual)
        if not manual:
            self.promote.setChecked(False)
        self.seed.setEnabled(manual)
        self.rand.setEnabled(manual)

    def _tab_changed(self, index):
        if index == self.pages['history']:
            self.refresh()

    def browse(self, field):
        path = QFileDialog.getExistingDirectory(self, '选择目录', field.text() or str(self.config_file.parent))
        if path:
            field.setText(path)
            self.refresh()

    def _work(self):
        if not self.parent_path.text().strip():
            raise ValueError('请填写工作父目录')
        return Path(self.parent_path.text().strip()).expanduser().absolute() / 'ake-stream'

    def _options(self, profiles, action, steps=()):
        work = self._work()
        history.check_root(work)
        base = self.base.text().strip()
        patterns = {key: box.expression() for key, box in self.filters.items()}
        for key in profiles:
            if key in patterns:
                if not patterns[key]:
                    raise ValueError(f'{PROFILES[key]} 请填写有效的容器正则')
                try:
                    re.compile(patterns[key], re.IGNORECASE)
                except re.error as exc:
                    raise ValueError(f'{PROFILES[key]} 正则无效 · {exc}') from exc
        manual = None
        if self.manual.isChecked() and steps and action != 'watch':
            manual = self.seed.text().strip(), self.rand.text().strip()
            if not all(manual):
                raise ValueError('请在手动更新页填写游戏版本和 rand_str')
        release = None
        if 'upload' in steps and not self.enable_r2.isChecked():
            raise ValueError('请在工具配置中启用 R2，或取消上传步骤')
        if 'publish' in steps or 'upload' in steps:
            release = replace(self.config, image_work_dir=str(work), public_dir=self.public.text().strip(),
                                rclone_path=self.rclone.text().strip(), r2_remote=self.remote.text().strip(),
                                r2_bucket=self.bucket.text().strip(), upload_concurrency=self.transfers.value(),
                                enable_r2='upload' in steps, manual_version_enabled=bool(manual),
                                manual_publish_latest=bool(manual and self.promote.isChecked()))
            publication.check_config(release, 'upload' in steps)
        return Options(work, steps=steps, release=release, baseline=Path(base) if base else None, concurrency=self.concurrency.value(),
                       strict=self.strict.isChecked(), patterns=patterns, manual=manual,
                       interval=self.interval.value(), catch_up=self.catch_up.isChecked(),
                       keep=self.keep.value(), auto_clean=self.auto_clean.isChecked())

    def _config_log(self, text):
        line = f'[配置] {text}'
        print(line, file=sys.stderr, flush=True)
        self.monitors['manual'].append(line)
        self.statusBar().showMessage(text)

    def _load(self, *, startup=False):
        if self.worker or self.cloud_thread:
            return
        config = load_config(self.config_file)
        if self.config_file != CONFIG_FILE:
            self._apply_config(config, startup)
            return
        self.shared_status.setText('正在读取云端共享配置…')
        self._config_log(self.shared_status.text())
        task = self.cloud_thread = SettingsTask(config, startup)
        self._busy(True)
        task.finished.connect(self._settings_ready)
        task.start()

    def _settings_ready(self):
        task = self.cloud_thread
        self._cloud_end()
        if not self.closing:
            self._apply_config(task.config, task.startup)

    def _apply_config(self, config, startup):
        self.config = config
        self.cloud_base = getattr(self.config, '_cloud_document', None)
        self.shared_status.setText(getattr(self.config, '_cloud_status', '离线配置'))
        data = self.config.to_dict()
        data.update(self.config.stream_options)
        data['strict'] = True
        for name, control in self._fields().items():
            if name not in data:
                continue
            if isinstance(control, QSpinBox):
                control.setValue(data[name])
            elif isinstance(control, QCheckBox):
                control.setChecked(data[name])
            else:
                control.setText(data[name])
        for key, boxes in [('table_steps', self.steps), ('watch_tasks', self.watched)]:
            for profile, control in boxes.items():
                control.setChecked(profile in data.get(key, ['table'] if key == 'watch_tasks' else list(publication.STEPS)))
        for key, name in IMAGE_KEYS.items():
            self._apply_profile(key, self.config.image_config(name), '共享本地配置')
        self.cloud_message.setText('已读取共享本地配置')
        self.refresh()
        if hasattr(config, '_cloud_status'):
            self._config_log(config._cloud_status)
        if startup and self.cloud_read.isChecked():
            self._cloud()

    def _apply_profile(self, key, config, source):
        self.filters[key].load(config.image_containers_filter, config.to_dict()['image_filter_rules'])
        self.cloud_labels[key].setText(source)

    def _fields(self):
        return dict(image_work_dir=self.parent_path, baseline=self.base, download_concurrency=self.concurrency,
                    public_dir=self.public, rclone_path=self.rclone, r2_remote=self.remote, r2_bucket=self.bucket,
                    enable_r2=self.enable_r2, image_read_cloud_config=self.cloud_read,
                    upload_concurrency=self.transfers, watch_upload_r2=self.watch_upload,
                    strict=self.strict, manual_version_enabled=self.manual, manual_seed_version=self.seed,
                    manual_rand_str=self.rand, watch_interval=self.interval, watch_update_on_start=self.catch_up,
                    manual_publish_latest=self.promote, keep=self.keep, auto_clean=self.auto_clean)

    def _profile(self, key):
        box = self.filters[key]
        pattern = box.expression()
        rules = box.rules() or [dict(mode='include', content=pattern)]
        return ImageParsingConfig.from_dict(dict(image_containers_filter=pattern, image_filter_rules=rules))

    def save(self):
        try:
            values = {key: field.value() if isinstance(field, QSpinBox) else field.isChecked()
                      if isinstance(field, QCheckBox) else field.text() for key, field in self._fields().items()}
            stream = dict(self.config.stream_options, table_steps=selection(self.steps), watch_tasks=selection(self.watched))
            for key in ('baseline', 'strict', 'keep', 'auto_clean'):
                stream[key] = values.pop(key)
            profiles = {}
            for key, name in IMAGE_KEYS.items():
                item = self._profile(key)
                old = self.config.image_config(name)
                profiles[name] = (old if old.digest() == item.digest() else item).to_dict()
            values.update(stream_options=stream, image_parsing_configs=profiles)
            edited = AppConfig.from_dict({**self.config.to_dict(), **values})
            save_config(edited, self.config_file, previous=self.config)
            if self.config_file == CONFIG_FILE:
                edited._cloud_document = self.cloud_base
            self.config = edited
        except (OSError, ValueError, ValidationError) as exc:
            QMessageBox.warning(self, '保存共享配置失败', str(exc))
            return False
        self.statusBar().showMessage('已保存共享配置', 3000)
        return True

    def _sync_settings(self):
        from ake_tool.tool_cloud import sync
        if not self.save():
            return
        try:
            sync(self.config, self.cloud_base)
            self.cloud_base = self.config._cloud_document
            self.shared_status.setText('云端共享设置已同步')
        except Exception as exc:
            QMessageBox.warning(self, '共享配置同步失败', str(exc))

    def _toggle_cloud(self, enabled):
        if enabled:
            self._cloud()
        else:
            for key, name in IMAGE_KEYS.items():
                self._apply_profile(key, self.config.image_config(name), '共享本地配置')
            self.cloud_message.setText('已关闭云端读取')

    def _image_status(self, text):
        self.cloud_message.setText(text)
        self._config_log(text)

    def _cloud(self, key=''):
        if self.worker or self.cloud_thread:
            return
        if not self.enable_r2.isChecked():
            self._image_status('R2 已关闭，图片规则使用共享本地配置')
            return
        if key:
            answer = QMessageBox.question(self, '同步图片配置',
                f'将当前{PROFILES[key]}规则同步到 {self.bucket.text()} 的资产索引？只更新此档案。',
                QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No, QMessageBox.StandardButton.No)
            if answer != QMessageBox.StandardButton.Yes or not self.save():
                return
        if key:
            self.cloud_message.setText('正在同步图片规则…')
        else:
            self._image_status('正在读取云端图片配置…')
        task = self.cloud_thread = CloudTask(self.config, IMAGE_KEYS.get(key))
        self._busy(True)
        task.loaded.connect(self._cloud_result)
        task.status.connect(self.cloud_message.setText if key else self._image_status)
        task.finished.connect(self._cloud_end)
        task.start()

    def _cloud_result(self, result):
        matched = 0
        for key, name in IMAGE_KEYS.items():
            item = result[name]
            matched += item.source == 'cloud'
            self._apply_profile(key, item.config, item.detail)
        self._image_status(f'云端图片配置读取完成，{matched}/2 份来自云端，其余使用本地配置' if matched < 2
                           else '云端图片配置读取完成，已应用标准和完整图片规则')

    def _cloud_end(self):
        self.cloud_thread.deleteLater()
        self.cloud_thread = None
        self._busy(False)
        if self.closing:
            QTimer.singleShot(0, self.close)

    def refresh(self):
        self.jobs, self.candidates = [], set()
        try:
            work = self._work()
            self.jobs = history.scan(work)
            self.candidates = history.expired(self.jobs, self.keep.value())
            self.history_info.setText(f'{len(self.jobs)} 项任务   ·   {len(self.candidates)} 项可清理     {work}')
        except (OSError, ValueError, ValidationError, TypeError) as exc:
            self.history_info.setText(f'读取历史失败 · {exc}')
        self.clean_button.setEnabled(bool(self.candidates) and self.worker is None and self.cloud_thread is None)
        self.table.setRowCount(len(self.jobs))
        for i, job in enumerate(self.jobs):
            data = job.result
            status = '输入' if job.mode == 'prepare' else '部分导出' if data.get('partial') else '导出'
            version = data.get('version', {}).get('hotfixVersion', '—')
            count = data.get('counts', {}).get('vfs_bytes')
            fields = [datetime.fromtimestamp(job.modified).strftime('%m-%d %H:%M:%S'), PROFILES.get(job.profile, job.profile),
                      status, version, size_text(count) if isinstance(count, int) else '—',
                      str(data['seconds']) + ' s' if 'seconds' in data else '—',
                      '可清理' if job.folder in self.candidates else '当前' if job.pinned else '保留', job.folder.name]
            for col, value in enumerate(fields):
                item = QTableWidgetItem(str(value))
                item.setToolTip(str(job.output))
                self.table.setItem(i, col, item)
        for key, field in self.paths.items():
            latest = self._recent(key, 'export')
            field.setText(f'最近完整导出  {latest.output}' if latest else '尚无完整导出记录')

    def _recent(self, profile, mode):
        return next((job for job in self.jobs if job.profile == profile and job.mode == mode
                     and (mode == 'prepare' or job.complete)), None)

    def confirm_clean(self):
        self.refresh()
        if not self.candidates:
            return
        paths = set(self.candidates)
        dialog = QMessageBox(self)
        dialog.setWindowTitle('清理历史任务')
        dialog.setText(f'永久删除这 {len(paths)} 个历史任务目录及对应记录？')
        dialog.setInformativeText(f'每类保留最近 {self.keep.value()} 次。可展开详细信息核对目录。')
        dialog.setDetailedText('\n'.join(str(path) for path in sorted(paths)))
        dialog.setStandardButtons(QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No)
        dialog.setDefaultButton(QMessageBox.StandardButton.No)
        if dialog.exec() == QMessageBox.StandardButton.Yes:
            self.start('clean', [], 'history', paths)

    def open_selected(self):
        i = self.table.currentRow()
        if 0 <= i < len(self.jobs):
            self._open(self.jobs[i].folder)
        else:
            self.statusBar().showMessage('请先选择一条历史任务', 4000)

    def open_work(self):
        try:
            work = self._work()
            history.check_root(work)
            work.mkdir(parents=True, exist_ok=True)
            self._open(work)
        except (ValueError, OSError, ValidationError) as exc:
            QMessageBox.warning(self, '无法打开工作目录', str(exc))

    def open_output(self, key, mode='export'):
        self.refresh()
        job = self._recent(key, mode)
        if job:
            self._open(job.output)
        else:
            self.statusBar().showMessage('尚无对应的完整任务记录。部分结果可在历史任务中查看。', 5000)

    def _open(self, path):
        if not path.is_dir() or path.resolve() != path or not QDesktopServices.openUrl(QUrl.fromLocalFile(str(path))):
            QMessageBox.warning(self, '无法打开目录', str(path))

    def _busy(self, busy):
        for item in self.locked:
            item.setEnabled(not busy)
        for key, item in self.cancels.items():
            item.setEnabled(busy and key == self.owner)
        self.clean_button.setEnabled(not busy and bool(self.candidates))

    def start(self, action, profiles, owner, allowed=None, steps=()):
        if self.worker is not None or self.cloud_thread:
            return
        if not profiles and action not in ('check', 'clean'):
            QMessageBox.information(self, '没有选择模块', '请至少勾选一个模块。')
            return
        try:
            if action == 'watch' and 'table' in profiles:
                steps = ('check', 'export', 'publish') + (('upload',) if self.watch_upload.isChecked() else ())
            opts = self._options(profiles, action, steps)
        except (ValueError, OSError, ValidationError) as exc:
            QMessageBox.warning(self, '任务配置有误', str(exc))
            return
        if not self.save():
            return
        opts = replace(opts, config=self.config)
        self.owner = owner
        self.active = ''
        worker = self.worker = Worker(opts, action, profiles, allowed)
        worker.checked.connect(self._checked)
        worker.step.connect(self._step)
        worker.message.connect(self._message)
        worker.stage.connect(self._stage)
        worker.progress.connect(self._progress)
        worker.result.connect(self._result)
        worker.summary.connect(self._summary)
        worker.finished.connect(self._finished)
        self._busy(True)
        for key in (self.cards if steps else ()):
            if key not in steps:
                self.cards[key].setText('未选择')
                self.cards[key].setStyleSheet('')
                continue
            self.cards[key].setText('监听中' if action == 'watch' else '等待中')
            self.cards[key].setStyleSheet('')
        self.monitors[owner].show('正在启动…', busy=True)
        self.statusBar().showMessage('自动监听已开启' if action == 'watch' else '正在执行任务…')
        worker.start()

    def _checked(self, version):
        timestamp = datetime.now().strftime('%H:%M:%S')
        for key, box in self.versions.items():
            if key == self.owner:
                box.set_version(version, timestamp)
        self._message('', f"游戏 {version['gameVersion']}   Seed {version['seedVersion']}   Hotfix {version['hotfixVersion']}")

    def _message(self, key, text):
        self.monitors[self.owner].append(f'[{PROFILES[key]}] {text}' if key else text)
        if key in self.monitors and key != self.owner:
            self.monitors[key].append(text)

    def _step(self, key, text):
        self.cards[key].setText(text)
        color = {'执行中': '#1d4ed8', '已完成': '#15803d', '失败': '#b91c1c'}.get(text, '#b45309')
        self.cards[key].setStyleSheet(f'color: {color}; font-weight: 600;')

    def _stage(self, key, text):
        self.active = key if text == '执行中' else ''
        if key == 'table' and text == '失败':
            for stage, card in self.cards.items():
                if card.text() == '执行中':
                    self._step(stage, '失败')
        self._message(key, text)
        if self.active:
            self.monitors[self.owner].show(f'{PROFILES[key]} · {text}', busy=True)
        if key in self.monitors:
            self.monitors[key].show(text, 1 if text == '已完成' else 0, 1 if text == '已完成' else 0, bool(self.active))

    def _progress(self, key, event):
        self._message(key, event.message)
        for target in {self.owner, key} & self.monitors.keys():
            self.monitors[target].show(f'{PROFILES[key]} · {event.stage}', event.current, event.total, True)

    def _result(self, key, result):
        counts = result['counts']
        details = [f"{result['seconds']:.2f} 秒", 'VFS ' + size_text(counts.get('vfs_bytes', 0)),
                   f"请求 {counts.get('vfs_requests', 0)} 次"]
        for name, title in [('written', '写出'), ('reused_tables', '复用表'), ('reused_images', '复用图片'),
                            ('indexed_tables', '索引复用表'), ('indexed_images', '已跳过图片容器'), ('changed_images', '变化容器'), ('raw_hits', '正文命中'), ('baseline_entries', '基线命中'),
                            ('downloaded_entries', '新下载'), ('fallbacks', '整包回退'), ('failed', '失败'),
                            ('unsupported', '未支持'), ('skipped_bundles', '跳过包'), ('warnings', '警告')]:
            if name in counts and (counts[name] or name == 'written'):
                details.append(f'{title} {counts[name]}')
        self._message(key, '  ·  '.join(details) + '\n' + result['output'])
        if key in self.paths and result['mode'] == 'export' and not result['partial']:
            self.paths[key].setText('最近完整导出  ' + result['output'])

    def _summary(self, text):
        self._message('', text)
        if text.startswith('任务失败') and self.cards['check'].text() == '执行中':
            self._step('check', '失败')
        monitor = self.monitors[self.owner]
        success = text.startswith(('完成 ', '版本检查完成', '已清理')) and '未完成' not in text
        monitor.show(text, int(success), int(success))
        self.statusBar().showMessage(text)
        if self.owner == 'watch' and text.startswith('完成 '):
            self.refresh()

    def cancel(self):
        if self.worker:
            self.worker.cancel()
            for item in self.cancels.values():
                item.setEnabled(False)
            self.monitors[self.owner].show('正在等待当前请求或解析进程退出…', busy=True)
            self.statusBar().showMessage('正在停止，请等待当前操作结束…')

    def _finished(self):
        for key in self.worker.options.steps:
            if self.cards[key].text() in ('等待中', '监听中', '执行中'):
                self.cards[key].setText('已取消' if self.worker.stop.is_set() else '未执行')
                self.cards[key].setStyleSheet('')
        if self.active in self.monitors and self.active != self.owner:
            self.monitors[self.active].show('已停止')
        self.worker.deleteLater()
        self.worker = None
        self._busy(False)
        if self.closing:
            QTimer.singleShot(0, self.close)
        else:
            self.refresh()

    def closeEvent(self, event):
        if self.cloud_thread:
            self.closing = True
            event.ignore()
            return
        if self.worker:
            self.closing = True
            self.cancel()
            event.ignore()
            return
        super().closeEvent(event)


def run_gui():
    app = QApplication.instance() or QApplication(sys.argv)
    app.setApplicationName('AKE Stream Tool')
    app.setOrganizationName('AKEDatabase')
    app.setFont(QFont('Microsoft YaHei UI', 9))
    window = MainWindow()
    window.show()
    return app.exec()
