@echo off
setlocal
cd /d "%~dp0"
if exist "application\CampusVision-Server.exe" (
  "application\CampusVision-Server.exe" start
) else (
  python backend\portable.py start
)
if errorlevel 1 (
  echo Operation failed. Check logs.
  pause
  exit /b 1
)
