"""Reusable controls for the streaming client."""
from PyQt6.QtCore import Qt
from PyQt6.QtGui import QFont
from PyQt6.QtWidgets import (QAbstractItemView, QComboBox, QFrame, QGridLayout, QGroupBox,
                             QHBoxLayout, QHeaderView, QLabel, QLineEdit, QPlainTextEdit,
                             QProgressBar, QPushButton, QTableWidget, QTableWidgetItem, QVBoxLayout)

from ake_tool.config import (CARD_REGEX, DEFAULT_IMAGE_CONTAINERS_FILTER, FULL_IMAGE_CONTAINERS_FILTER,
                             build_containers_filter, default_full_image_filter_rules,
                             default_image_filter_rules, normalize_containers_filter)
from ake_tool.desktop_ui import append_console_log
from ake_tool.errors import ValidationError

DEFAULTS = {
    'image': (DEFAULT_IMAGE_CONTAINERS_FILTER, default_image_filter_rules()),
    'image_full': (FULL_IMAGE_CONTAINERS_FILTER, default_full_image_filter_rules()),
    'prefab': (CARD_REGEX, [{'mode': 'include', 'content': CARD_REGEX}]),
}


def label(text, name='', wrap=False):
    widget = QLabel(text)
    widget.setTextFormat(Qt.TextFormat.PlainText)
    widget.setObjectName(name)
    widget.setWordWrap(wrap)
    return widget


def button(text, callback, name=''):
    widget = QPushButton(text)
    widget.setObjectName(name)
    widget.clicked.connect(lambda: callback())
    return widget


def row(*widgets):
    layout = QHBoxLayout()
    for widget in widgets:
        if widget is None:
            layout.addStretch()
        else:
            layout.addWidget(widget)
    return layout


def grid_table(columns):
    table = QTableWidget(0, len(columns))
    table.setHorizontalHeaderLabels(columns)
    table.verticalHeader().hide()
    table.setSelectionBehavior(QAbstractItemView.SelectionBehavior.SelectRows)
    table.horizontalHeader().setSectionResizeMode(QHeaderView.ResizeMode.ResizeToContents)
    table.horizontalHeader().setStretchLastSection(True)
    table.setAlternatingRowColors(True)
    return table


def size_text(count):
    for unit in ('B', 'KiB', 'MiB', 'GiB', 'TiB'):
        if count < 1024 or unit == 'TiB':
            return f'{count:.0f} B' if unit == 'B' else f'{count:.2f} {unit}'
        count /= 1024


class VersionBox(QGroupBox):
    def __init__(self, name):
        super().__init__(name)
        layout = QGridLayout(self)
        self.values = []
        for i, text in enumerate(('游戏版本', 'Seed 版本', 'Hotfix', '最近检查')):
            value = label('尚未检查' if i == 0 else '—', 'versionValue')
            value.setTextInteractionFlags(Qt.TextInteractionFlag.TextSelectableByMouse)
            layout.addWidget(label(text), 0, i)
            layout.addWidget(value, 1, i)
            self.values.append(value)
            layout.setColumnStretch(i, 2 if i == 2 else 1)

    def set_version(self, version, timestamp):
        for widget, text in zip(self.values, (version['gameVersion'], version['seedVersion'],
                                               version['hotfixVersion'], timestamp)):
            widget.setText(str(text))
        self.setToolTip(f"main {version['mainVersion']}     initial {version['initialVersion']}")


class Monitor:
    def __init__(self, layout, title):
        frame = QFrame()
        frame.setObjectName('statusFrame')
        status = QVBoxLayout(frame)
        self.status = label('就绪', 'statusLabel', True)
        self.percent = label('—', 'percentLabel')
        status.addLayout(row(self.status, None, self.percent))
        self.bar = QProgressBar()
        self.bar.setTextVisible(False)
        self.bar.setValue(0)
        status.addWidget(self.bar)
        layout.addWidget(frame)
        group = QGroupBox(title)
        body = QVBoxLayout(group)
        self.log = QPlainTextEdit()
        self.log.setReadOnly(True)
        self.log.setMaximumBlockCount(3000)
        self.log.setMinimumHeight(136)
        self.log.setFont(QFont('Cascadia Mono', 9))
        body.addWidget(self.log, 1)
        body.addLayout(row(None, button('清空日志', self.log.clear)))
        layout.addWidget(group, 1)

    def show(self, text, current=0, total=0, busy=False):
        self.status.setText(text)
        self.bar.setRange(0, 0 if busy and not total else 100)
        value = min(100, max(0, int(current * 100 / total))) if total else 0
        self.bar.setValue(value)
        self.percent.setText(f'{current:,} / {total:,}   {value}%' if total else '…' if busy else '—')

    def append(self, text):
        append_console_log(self.log, text)


class FilterBox(QGroupBox):
    def __init__(self, profile):
        super().__init__(('Prefab' if profile == 'prefab' else '图片') + '容器正则')
        self.profile = profile
        layout = QVBoxLayout(self)
        self.pattern = QLineEdit()
        self.pattern.setClearButtonEnabled(True)
        self.pattern.setPlaceholderText('输入正则，或粘贴 --containers_filter 参数')
        layout.addLayout(row(label('--containers_filter'), self.pattern, button('恢复默认', self.reset)))
        layout.addWidget(label('直接编辑正则会切换为自定义表达式。编辑下表将重新生成正则。', 'pathHint'))
        self.mode = QComboBox()
        self.mode.addItems(['包含', '排除'])
        self.content = QLineEdit()
        self.content.setPlaceholderText('输入资源路径或正则片段')
        self.content.returnPressed.connect(self.add)
        layout.addLayout(row(label('添加正则'), self.mode, self.content, button('添加单项', self.add, 'secondaryButton'),
                             button('删除选中', self.remove), button('清空单项', self.clear)))
        self.table = grid_table(['规则', '内容（可双击编辑）'])
        self.table.setFixedHeight(146)
        layout.addWidget(self.table)
        self.reset()
        self.table.itemChanged.connect(self.rebuild)
        self.pattern.textEdited.connect(lambda: self.table.setRowCount(0))

    def reset(self):
        self.load(*DEFAULTS[self.profile])

    def load(self, pattern, rules):
        self.table.blockSignals(True)
        self.table.setRowCount(0)
        for rule in rules:
            self.insert(rule['mode'], rule['content'])
        self.table.blockSignals(False)
        self.pattern.setText(pattern)

    def insert(self, mode, content):
        i = self.table.rowCount()
        self.table.insertRow(i)
        item = QTableWidgetItem('包含' if mode == 'include' else '排除')
        item.setFlags(item.flags() & ~Qt.ItemFlag.ItemIsEditable)
        self.table.setItem(i, 0, item)
        self.table.setItem(i, 1, QTableWidgetItem(content))

    def rules(self):
        return [dict(mode='include' if self.table.item(i, 0).text() == '包含' else 'exclude',
                     content=self.table.item(i, 1).text().strip()) for i in range(self.table.rowCount())
                if self.table.item(i, 1) and self.table.item(i, 1).text().strip()]

    def add(self):
        text = self.content.text().strip()
        if not text:
            self.content.setFocus()
            return
        if not self.table.rowCount() and self.expression():
            self.insert('include', self.expression())
        self.insert('exclude' if self.mode.currentIndex() else 'include', text)
        self.content.clear()
        self.table.scrollToBottom()

    def remove(self):
        rows = [item.row() for item in self.table.selectionModel().selectedRows()]
        if not rows:
            return
        for index in sorted(rows, reverse=True):
            self.table.removeRow(index)
        self.rebuild()

    def clear(self):
        self.table.setRowCount(0)
        self.rebuild()

    def expression(self):
        return normalize_containers_filter(self.pattern.text())

    def rebuild(self):
        try:
            expression = build_containers_filter(self.rules())
        except ValidationError as exc:
            self.pattern.clear()
            self.pattern.setPlaceholderText(str(exc))
            return
        self.pattern.setPlaceholderText('输入正则，或粘贴 --containers_filter 参数')
        self.pattern.setText(expression)
