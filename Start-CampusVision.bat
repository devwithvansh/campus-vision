@echo off
setlocal EnableDelayedExpansion
title CAMPUS VISION - Starting Centralized Monitoring

set "CV_ROOT=%~dp0"
if "%CV_ROOT:~-1%"=="\" set "CV_ROOT=%CV_ROOT:~0,-1%"
set "CAMPUS_VISION_ROOT=%CV_ROOT%"

echo ==================================================
echo                  CAMPUS VISION
echo           Centralized Camera Monitoring
echo ==================================================
echo.

REM Create writable directories
for %%D in ("data\database" "data\configuration" "data\security" "data\backups" "data\saved-views" "logs" "temporary") do (
    if not exist "%CV_ROOT%\%%~D" mkdir "%CV_ROOT%\%%~D"
)

set "CV_PORT=8080"
set "CV_URL=http://127.0.0.1:%CV_PORT%"

REM Check if already running and healthy
powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%CV_URL%/api/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
if !ERRORLEVEL! EQU 0 (
    echo [OK] Campus Vision is already running.
    echo Opening browser...
    start "" "%CV_URL%"
    exit /b 0
)

REM Start MediaMTX if bundled binary is present
if exist "%CV_ROOT%\streaming\mediamtx\mediamtx.exe" (
    echo [..] Starting MediaMTX streaming gateway...
    powershell -NoProfile -Command "$p = Start-Process -FilePath '%CV_ROOT%\streaming\mediamtx\mediamtx.exe' -ArgumentList '%CV_ROOT%\streaming\mediamtx\mediamtx.yml' -WorkingDirectory '%CV_ROOT%\streaming\mediamtx' -WindowStyle Hidden -PassThru; Set-Content -Path '%CV_ROOT%\temporary\mediamtx.pid' -Value $p.Id"
    echo [OK] Streaming engine started
) else (
    echo [INFO] MediaMTX binary not found in streaming\mediamtx\ - live UI will run without gateway.
)

REM Start standalone backend executable (or Python source fallback during dev)
if exist "%CV_ROOT%\application\CampusVision-Server.exe" (
    echo [..] Starting Campus Vision backend server...
    powershell -NoProfile -Command "$p = Start-Process -FilePath '%CV_ROOT%\application\CampusVision-Server.exe' -WorkingDirectory '%CV_ROOT%' -WindowStyle Hidden -PassThru; Set-Content -Path '%CV_ROOT%\temporary\server.pid' -Value $p.Id"
) else (
    echo [..] Starting Campus Vision backend from source...
    powershell -NoProfile -Command "$p = Start-Process -FilePath 'python' -ArgumentList '-m','uvicorn','app.main:app','--host','127.0.0.1','--port','%CV_PORT%' -WorkingDirectory '%CV_ROOT%\backend' -WindowStyle Hidden -PassThru; Set-Content -Path '%CV_ROOT%\temporary\server.pid' -Value $p.Id"
)

REM Wait for backend health endpoint (up to 25 seconds)
set "READY=0"
for /L %%I in (1,1,25) do (
    if "!READY!"=="0" (
        timeout /t 1 /nobreak >nul
        powershell -NoProfile -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%CV_URL%/api/health' -TimeoutSec 2; if ($r.StatusCode -eq 200) { exit 0 } else { exit 1 } } catch { exit 1 }"
        if !ERRORLEVEL! EQU 0 set "READY=1"
    )
)

if "!READY!"=="0" (
    echo.
    echo [ERROR] Campus Vision backend did not respond at %CV_URL%.
    echo Check log file: %CV_ROOT%\logs\campus_vision.log
    pause
    exit /b 1
)

echo [OK] Database initialized
echo [OK] Backend server started
echo [OK] Web application ready
echo.
echo ==================================================
echo Campus Vision is running successfully.
echo.
echo Application Address:
echo %CV_URL%
echo.
echo Opening browser automatically...
echo ==================================================

start "" "%CV_URL%"
timeout /t 2 /nobreak >nul
exit /b 0
