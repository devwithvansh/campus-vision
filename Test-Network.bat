@echo off
setlocal
cd /d "%~dp0"
if exist "application\CampusVision-Server.exe" (
  "application\CampusVision-Server.exe" test-network
) else (
  python backend\portable.py test-network
)
pause
