@echo off
setlocal
set "CV_ROOT=%~dp0"
if "%CV_ROOT:~-1%"=="\" set "CV_ROOT=%CV_ROOT:~0,-1%"
echo Available backups in %CV_ROOT%\data\backups:
dir /b "%CV_ROOT%\data\backups\*.zip" 2>nul
echo.
set /p BFILE="Enter backup filename to restore: "
if not exist "%CV_ROOT%\data\backups\%BFILE%" (
    echo [ERROR] Backup file not found.
    pause
    exit /b 1
)
call "%~dp0Stop-CampusVision.bat"
powershell -NoProfile -Command "Expand-Archive -Path '%CV_ROOT%\data\backups\%BFILE%' -DestinationPath '%CV_ROOT%\data' -Force"
echo [OK] Backup restored. Restarting Campus Vision...
call "%~dp0Start-CampusVision.bat"
