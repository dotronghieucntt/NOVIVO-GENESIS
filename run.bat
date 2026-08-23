@echo off
chcp 65001 >nul
setlocal

title NOVIVO GENESIS Watchdog Launcher
set "ROOT=%~dp0"
set "LAUNCHER=%ROOT%start_watchdog.vbs"

if not exist "%LAUNCHER%" (
    echo [LOI] Khong tim thay: %LAUNCHER%
    pause
    exit /b 1
)

:: Chi mo Watchdog NOVIVO GENESIS. Watchdog tu quan ly Backend, Frontend va Tunnel.
:: Khong kill python/node/cloudflared cua bat ky project nao khac.
wscript.exe "%LAUNCHER%"
exit /b 0
