@echo off
setlocal EnableDelayedExpansion
title CAMPUS VISION - Installation Verification

set "CV_ROOT=%~dp0"
if "%CV_ROOT:~-1%"=="\" set "CV_ROOT=%CV_ROOT:~0,-1%"

echo ==================================================
echo        CAMPUS VISION INSTALLATION VERIFIER
echo ==================================================
echo Root Directory: %CV_ROOT%
echo.

if "%PROCESSOR_ARCHITECTURE%"=="AMD64" (echo [PASS] Windows x64 architecture) else (echo [FAIL] Windows x64 required)
if exist "%CV_ROOT%\Start-CampusVision.bat" (echo [PASS] Launcher scripts present) else (echo [FAIL] Missing Start-CampusVision.bat)
if exist "%CV_ROOT%\application\CampusVision-Server.exe" (echo [PASS] Standalone backend executable present) else (echo [INFO] Dev source mode: backend\app\main.py)
if exist "%CV_ROOT%\application\frontend\index.html" (echo [PASS] Packaged frontend present) else (
    if exist "%CV_ROOT%\frontend\dist\index.html" (echo [PASS] Built frontend present in frontend\dist) else (echo [FAIL] Built frontend missing)
)
if exist "%CV_ROOT%\streaming\mediamtx\mediamtx.exe" (echo [PASS] MediaMTX binary bundled) else (echo [WARN] MediaMTX binary not bundled yet)
if exist "%CV_ROOT%\streaming\ffmpeg\ffmpeg.exe" (echo [PASS] FFmpeg binary bundled) else (echo [WARN] FFmpeg binary not bundled yet)
if exist "%CV_ROOT%\streaming\ffmpeg\ffprobe.exe" (echo [PASS] FFprobe binary bundled) else (echo [WARN] FFprobe binary not bundled yet)

powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:8080/api/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { Write-Host '[PASS] Backend health endpoint responding' } } catch { Write-Host '[INFO] Backend is not currently running (start with Start-CampusVision.bat)' }"
echo [INFO] Internet Connection: Not Required (100%% offline LAN operation)
echo.
pause
