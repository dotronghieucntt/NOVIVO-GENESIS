@echo off
chcp 65001 >nul
title Configure genesis.novivo.net Tunnel

net session >nul 2>&1
if not "%errorlevel%"=="0" (
    echo Dang yeu cau quyen Administrator de sua Cloudflared service config...
    powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
    exit /b 0
)

set "CONFIG=C:\Windows\System32\config\systemprofile\.cloudflared\config.yml"
set "USERCONFIG=%USERPROFILE%\.cloudflared\config.yml"

if not exist "%CONFIG%" (
    echo [LOI] Khong tim thay service config: %CONFIG%
    echo Thu config user: %USERCONFIG%
    if exist "%USERCONFIG%" set "CONFIG=%USERCONFIG%"
)

if not exist "%CONFIG%" (
    echo [LOI] Khong tim thay Cloudflared config.
    pause
    exit /b 1
)

echo Dang cap nhat: %CONFIG%
powershell -NoProfile -ExecutionPolicy Bypass -Command "$path='%CONFIG%'; $content=Get-Content $path -Raw; if ($content -notmatch 'hostname:\s*genesis\.novivo\.net') { $rule='  - hostname: genesis.novivo.net`r`n    service: http://localhost:5173`r`n'; $content=$content -replace '(?m)^  - service: http://localhost:3100\s*$', ($rule + '  - service: http://localhost:3100'); Set-Content -Path $path -Value $content -Encoding utf8; Write-Host 'Da them genesis.novivo.net -> localhost:5173'; } else { Write-Host 'Rule genesis.novivo.net da ton tai'; }"

echo Dam bao DNS route ton tai...
"C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel route dns 25efb4de-56c2-49fd-9652-b300780c9f57 genesis.novivo.net

echo Restart Cloudflared service...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Restart-Service -Name cloudflared -Force -ErrorAction Stop; Start-Sleep -Seconds 2; Get-Service -Name cloudflared | Format-Table Name,Status,StartType -AutoSize"

echo Hoan tat. Hay mo watchdog.bat va Start All, sau do kiem tra https://genesis.novivo.net
pause
