"""Shared Qt presentation for the data and streaming desktop clients."""
import re
from datetime import datetime

from PyQt6.QtGui import QColor, QFont, QTextCharFormat, QTextCursor
from PyQt6.QtWidgets import QPlainTextEdit

DESKTOP_STYLE = """
QMainWindow, QWidget { background: #f5f7fb; color: #182230; font-size: 13px; }
QTabWidget::pane { border: 0; }
QTabBar::tab { background: #e8edf5; border: 1px solid #cbd5e1; border-bottom: 0;
               padding: 9px 24px; min-width: 92px; font-weight: 650; }
QTabBar::tab:selected { background: #f5f7fb; color: #1d4ed8; }
QLabel#pageTitle { font-size: 25px; font-weight: 700; color: #0f172a; }
QLabel#subtitle, QLabel#pathHint { color: #64748b; }
QLabel#pathHint { font-size: 11px; }
QLabel#versionValue { font-size: 16px; font-weight: 650; color: #1d4ed8; }
QGroupBox { background: white; border: 1px solid #dce3ee; border-radius: 9px;
            margin-top: 10px; padding: 12px; font-weight: 650; }
QGroupBox::title { subcontrol-origin: margin; left: 12px; padding: 0 5px; }
QLineEdit, QSpinBox, QComboBox, QPlainTextEdit, QTableWidget {
    background: #fbfdff; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px;
}
QLineEdit:focus, QSpinBox:focus, QComboBox:focus, QTableWidget:focus {
    border-color: #3b82f6;
}
QHeaderView::section { background: #eef2f7; border: 0; border-bottom: 1px solid #cbd5e1;
                       padding: 6px; font-weight: 650; }
QPushButton { background: white; border: 1px solid #cbd5e1; border-radius: 6px;
              padding: 8px 14px; font-weight: 600; }
QPushButton:hover { background: #eef4ff; border-color: #94b4ec; }
QPushButton:disabled { color: #94a3b8; background: #f1f5f9; }
QPushButton#primaryButton { background: #2563eb; color: white; border-color: #2563eb; }
QPushButton#primaryButton:hover { background: #1d4ed8; }
QPushButton#secondaryButton { color: #1d4ed8; border-color: #93b4ef; }
QPushButton#dangerButton { color: #b91c1c; border-color: #f0a3a3; }
QFrame#statusFrame { background: white; border: 1px solid #dce3ee; border-radius: 9px; }
QFrame#appcodeFrame { background: #eef4ff; border: 1px solid #bfd1f5; border-radius: 9px; }
QLabel#appcodeLabel { color: #1d4ed8; font-weight: 700; min-width: 72px; }
QFrame#stepCard { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 7px; }
QLabel#stepStatus { color: #64748b; font-size: 12px; }
QLabel#statusLabel { font-weight: 650; }
QLabel#percentLabel { color: #475569; }
QProgressBar { background: #e2e8f0; border: 0; border-radius: 5px; height: 10px; }
QProgressBar::chunk { background: #2563eb; border-radius: 5px; }
"""


ANSI_CSI_RE = re.compile(r"\x1b\[([0-?]*)([ -/]*)([@-~])")
ANSI_COLORS = (
    "#1f2937",
    "#b91c1c",
    "#15803d",
    "#a16207",
    "#1d4ed8",
    "#a21caf",
    "#0e7490",
    "#e2e8f0",
)
ANSI_BRIGHT_COLORS = (
    "#64748b",
    "#ef4444",
    "#22c55e",
    "#eab308",
    "#3b82f6",
    "#d946ef",
    "#06b6d4",
    "#ffffff",
)


def _ansi_indexed_color(index: int) -> QColor:
    if index < 8:
        return QColor(ANSI_COLORS[index])
    if index < 16:
        return QColor(ANSI_BRIGHT_COLORS[index - 8])
    if index < 232:
        value = index - 16
        levels = (0, 95, 135, 175, 215, 255)
        return QColor(
            levels[(value // 36) % 6],
            levels[(value // 6) % 6],
            levels[value % 6],
        )
    gray = 8 + min(index - 232, 23) * 10
    return QColor(gray, gray, gray)


def _apply_ansi_sgr(current: QTextCharFormat, raw_parameters: str) -> QTextCharFormat:
    result = QTextCharFormat(current)
    try:
        parameters = [int(value or 0) for value in raw_parameters.split(";")]
    except ValueError:
        return result
    index = 0
    while index < len(parameters):
        code = parameters[index]
        if code == 0:
            result = QTextCharFormat()
        elif code == 1:
            result.setFontWeight(QFont.Weight.Bold.value)
        elif code == 2:
            result.setFontWeight(QFont.Weight.Light.value)
        elif code == 3:
            result.setFontItalic(True)
        elif code == 4:
            result.setFontUnderline(True)
        elif code == 22:
            result.setFontWeight(QFont.Weight.Normal.value)
        elif code == 23:
            result.setFontItalic(False)
        elif code == 24:
            result.setFontUnderline(False)
        elif 30 <= code <= 37:
            result.setForeground(QColor(ANSI_COLORS[code - 30]))
        elif 90 <= code <= 97:
            result.setForeground(QColor(ANSI_BRIGHT_COLORS[code - 90]))
        elif code == 39:
            result.clearForeground()
        elif 40 <= code <= 47:
            result.setBackground(QColor(ANSI_COLORS[code - 40]))
        elif 100 <= code <= 107:
            result.setBackground(QColor(ANSI_BRIGHT_COLORS[code - 100]))
        elif code == 49:
            result.clearBackground()
        elif code in {38, 48} and index + 2 < len(parameters):
            target_foreground = code == 38
            mode = parameters[index + 1]
            if mode == 5:
                color = _ansi_indexed_color(max(0, min(parameters[index + 2], 255)))
                if target_foreground:
                    result.setForeground(color)
                else:
                    result.setBackground(color)
                index += 2
            elif mode == 2 and index + 4 < len(parameters):
                color = QColor(
                    max(0, min(parameters[index + 2], 255)),
                    max(0, min(parameters[index + 3], 255)),
                    max(0, min(parameters[index + 4], 255)),
                )
                if target_foreground:
                    result.setForeground(color)
                else:
                    result.setBackground(color)
                index += 4
        index += 1
    return result


def _insert_ansi_text(cursor: QTextCursor, text: str) -> None:
    position = 0
    current_format = QTextCharFormat()
    for match in ANSI_CSI_RE.finditer(text):
        if match.start() > position:
            cursor.insertText(text[position : match.start()], current_format)
        if match.group(3) == "m" and not match.group(2):
            current_format = _apply_ansi_sgr(current_format, match.group(1))
        position = match.end()
    if position < len(text):
        cursor.insertText(text[position:], current_format)


def append_console_log(widget: QPlainTextEdit, message: str) -> None:
    timestamp = datetime.now().strftime("%H:%M:%S")
    timestamp_format = QTextCharFormat()
    timestamp_format.setForeground(QColor("#64748b"))
    cursor = widget.textCursor()
    cursor.movePosition(QTextCursor.MoveOperation.End)
    for line in message.splitlines() or [""]:
        if cursor.position() > 0:
            cursor.insertBlock()
        cursor.insertText(f"{timestamp}  ", timestamp_format)
        _insert_ansi_text(cursor, line)
    widget.setTextCursor(cursor)
    widget.ensureCursorVisible()
