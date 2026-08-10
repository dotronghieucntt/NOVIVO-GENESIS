@echo off
chcp 65001 >nul
title NOVIVO GENESIS

set "ROOT=%~dp0"
set "WATCHDOG=%ROOT%watchdog.py"
set "VENV_PYTHON=%ROOT%backend\venv\Scripts\python.exe"

if not exist "%WATCHDOG%" (
    exit /b 1
)

:: Always reopen only the NOVIVO GENESIS Watchdog GUI.
:: Watchdog auto-starts the correct Backend, Frontend and genesis.novivo.net tunnel after 3 seconds.
:: Kill only an existing Watchdog from this exact project; do not touch other projects.
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "$root='%ROOT%'; $watchdog='%WATCHDOG%'; $lock=Join-Path $root '.watchdog.pid'; Get-CimInstance Win32_Process | ForEach-Object { $cmd=$_.CommandLine; $name=$_.Name; if($_.ProcessId -ne $PID -and $cmd -and ($name -in @('python.exe','pythonw.exe')) -and (($cmd -like ('*'+$watchdog+'*')) -or (($cmd -like ('*'+$root+'*')) -and ($cmd -like '*watchdog.py*')))){ Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } }; Remove-Item -LiteralPath $lock -Force -ErrorAction SilentlyContinue" >nul 2>&1

:: Use minimized python.exe instead of pythonw.exe because this watchdog can re-spawn under system Python.
:: The visible window to monitor is the Watchdog GUI; the console is minimized and not used.
if exist "%VENV_PYTHON%" (
    start "NOVIVO GENESIS Watchdog" /min "%VENV_PYTHON%" "%WATCHDOG%"
) else (
    start "NOVIVO GENESIS Watchdog" /min python.exe "%WATCHDOG%"
)

exit /b 0
