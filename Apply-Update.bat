@echo off
setlocal
cd /d "%~dp0"
"application\CampusVision-Server.exe" update
if errorlevel 1 (
  echo Update failed. Keep your original installation.
  pause
  exit /b 1
)
pause
