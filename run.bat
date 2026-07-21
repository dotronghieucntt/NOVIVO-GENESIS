@echo off
chcp 65001 >nul
title NOVIVO GENESIS

echo.
echo  ==========================================
echo    NOVIVO GENESIS - Khoi dong...
echo  ==========================================
echo.

set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "FRONTEND=%ROOT%frontend"

:: â”€â”€ Kill duplicate NOVIVO GENESIS backend/frontend processes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
echo [1/3] Don dep tien trinh cu cua NOVIVO GENESIS...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$root=(Resolve-Path '%ROOT%').Path; $patterns=@('watchdog.py','watchdog.py','uvicorn main:app','npm run dev','npm run electron:frontend','electron:frontend','electron:dev','vite','wait-on','concurrently','node_modules\.bin\electron','electron\dist\electron'); $procs=Get-CimInstance Win32_Process; foreach($p in $procs){ $cmd=$p.CommandLine; if(-not $cmd){ continue }; if($p.ProcessId -eq $PID){ continue }; if($cmd -like '*run.bat*' -or $cmd -like '*run_watchdog.bat*'){ continue }; $kill=$false; foreach($pat in $patterns){ if($cmd -like ('*'+$pat+'*')){ if($cmd -like ('*'+$root+'*') -or $cmd -like '*npm run electron:frontend*' -or $cmd -like '*npm run dev*' -or $cmd -like '*set ELECTRON_RUN_AS_NODE=*'){ $kill=$true } } }; if($kill){ Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue } }; foreach($port in 8001,5173){ $conns=Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue; foreach($c in $conns){ Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue } }" >nul 2>&1
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Sleep -Seconds 2" >nul 2>&1
echo     OK

:: â”€â”€ Start Genesis Watchdog GUI â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
echo [2/3] Khoi dong Backend port 8001 (watchdog GUI)...
call "%ROOT%watchdog.bat"
echo     OK

:: â”€â”€ Wait for backend to boot â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Sleep -Seconds 6" >nul 2>&1

:: â”€â”€ Start Frontend â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
echo [3/3] Khoi dong Frontend + Electron App...
start "Vite Frontend" /d "%FRONTEND%" cmd /k "npm run dev"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$deadline=(Get-Date).AddSeconds(45); while((Get-Date) -lt $deadline){ try { $fe=(Invoke-WebRequest -Uri 'http://localhost:5173' -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200; $be=(Invoke-WebRequest -Uri 'http://localhost:8001/health' -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200; if($fe -and $be){ exit 0 } } catch {} Start-Sleep -Milliseconds 1000 }; exit 1" >nul 2>&1
start "Electron App" /d "%FRONTEND%" cmd /k "set ELECTRON_RUN_AS_NODE=& node_modules\.bin\electron.cmd . --no-sandbox"
echo     OK

echo.
echo  Done! Cua so app se hien ra sau vai giay.
echo.
exit /b 0

