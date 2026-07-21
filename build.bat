@echo off
chcp 65001 >nul
title NOVIVO GENESIS - Build

set "ROOT=%~dp0"
set "BACKEND=%ROOT%backend"
set "FRONTEND=%ROOT%frontend"
set "VENV_PYI=%BACKEND%\venv\Scripts\pyinstaller.exe"

echo.
echo  ==========================================
echo    NOVIVO GENESIS - Build Backend + Electron
echo  ==========================================
echo.

:: ── Kiem tra venv pyinstaller ton tai ────────────────────────────────────
if not exist "%VENV_PYI%" (
    echo [LOI] Khong tim thay: %VENV_PYI%
    echo       Chay: cd backend ^&^& python -m venv venv ^&^& venv\Scripts\pip install -r requirements.txt
    pause & exit /b 1
)

:: ─────────────────────────────────────────────────────────────────────────
:: BUOC 1: Build backend (dung venv pyinstaller, KHONG dung py -m PyInstaller)
:: ─────────────────────────────────────────────────────────────────────────
echo [1/3] Build backend...
cd "%BACKEND%"
"%VENV_PYI%" novivo_genesis_backend.spec ^
    --distpath "../dist-backend" ^
    --workpath "../build-backend" ^
    --noconfirm --clean

if errorlevel 1 (
    echo.
    echo [LOI] Build backend that bai! Xem log o tren.
    pause & exit /b 1
)

echo [OK] Backend da build xong.
echo.

:: ─────────────────────────────────────────────────────────────────────────
:: BUOC 2: Build frontend (Vite)
:: ─────────────────────────────────────────────────────────────────────────
echo [2/3] Build frontend...
cd "%FRONTEND%"
call npm run build
if errorlevel 1 (
    echo [LOI] Build frontend that bai!
    pause & exit /b 1
)
echo [OK] Frontend da build xong.
echo.

:: ─────────────────────────────────────────────────────────────────────────
:: BUOC 3: Package Electron
:: ─────────────────────────────────────────────────────────────────────────
echo [3/3] Package Electron...
set CSC_IDENTITY_AUTO_DISCOVERY=false
set WIN_CSC_LINK=
call npx electron-builder --win portable --x64 --publish never
if errorlevel 1 (
    echo [LOI] Package Electron that bai!
    pause & exit /b 1
)

echo.
echo  ==========================================
echo    XONG! File exe o: frontend\dist-electron\
echo  ==========================================
echo.
pause
