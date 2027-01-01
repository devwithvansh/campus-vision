@echo off
setlocal EnableDelayedExpansion
title CAMPUS VISION - Stopping Services

set "CV_ROOT=%~dp0"
if "%CV_ROOT:~-1%"=="\" set "CV_ROOT=%CV_ROOT:~0,-1%"

echo Stopping Campus Vision managed services...

if exist "%CV_ROOT%\temporary\server.pid" (
    set /p SPID=<"%CV_ROOT%\temporary\server.pid"
    if defined SPID (
        powershell -NoProfile -Command "Stop-Process -Id !SPID! -Force -ErrorAction SilentlyContinue"
        echo [OK] Stopped backend process (PID !SPID!)
    )
    del /q "%CV_ROOT%\temporary\server.pid" >nul 2>&1
)

if exist "%CV_ROOT%\temporary\mediamtx.pid" (
    set /p MPID=<"%CV_ROOT%\temporary\mediamtx.pid"
    if defined MPID (
        powershell -NoProfile -Command "Stop-Process -Id !MPID! -Force -ErrorAction SilentlyContinue"
        echo [OK] Stopped MediaMTX gateway (PID !MPID!)
    )
    del /q "%CV_ROOT%\temporary\mediamtx.pid" >nul 2>&1
)

echo [OK] Campus Vision stopped cleanly. Data and configurations preserved.
timeout /t 2 /nobreak >nul
exit /b 0
