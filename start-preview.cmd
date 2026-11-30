@echo off
setlocal
title AKEDatabase - Local Preview
pushd "%~dp0" || exit /b 1

where node.exe >nul 2>&1
if errorlevel 1 (
    echo Install Node.js 24 LTS, then run this file again.
    goto :failed
)

if exist "node_modules\.bin\vite.cmd" goto :serve
echo Installing project dependencies...
where pnpm.cmd >nul 2>&1
if errorlevel 1 goto :corepack
call pnpm.cmd install --frozen-lockfile
if errorlevel 1 goto :failed
goto :serve

:corepack
where corepack.cmd >nul 2>&1
if errorlevel 1 (
    echo Install pnpm or Corepack, then run this file again.
    goto :failed
)
call corepack.cmd pnpm install --frozen-lockfile
if errorlevel 1 goto :failed

:serve
echo Keep this window open while previewing. Press Ctrl+C to stop.
call "node_modules\.bin\vite.cmd" --host 127.0.0.1 --open
if errorlevel 1 goto :failed
popd
exit /b 0

:failed
pause
popd
exit /b 1
