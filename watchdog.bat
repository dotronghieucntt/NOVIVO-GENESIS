@echo off
chcp 65001 >nul
title NOVIVO GENESIS Watchdog

set "ROOT=%~dp0"
set "PYTHON=python"
set "WATCHDOG=%ROOT%watchdog.py"

if not exist "%WATCHDOG%" (
    echo [LOI] Khong tim thay file Watchdog: %WATCHDOG%
    pause
    exit /b 1
)

echo Dang mo NOVIVO GENESIS Watchdog...
start "NOVIVO GENESIS Watchdog" /d "%ROOT%" "%PYTHON%" "%WATCHDOG%"
exit /b 0
