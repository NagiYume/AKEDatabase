@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "PYTHONUTF8=1"
set "PYTHON=python"
if exist "..\ake-data-tool\.venv\Scripts\python.exe" set "PYTHON=..\ake-data-tool\.venv\Scripts\python.exe"
if exist ".venv\Scripts\python.exe" set "PYTHON=.venv\Scripts\python.exe"
"%PYTHON%" -m ake_stream gui
if errorlevel 1 pause
