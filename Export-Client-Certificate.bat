@echo off
setlocal
cd /d "%~dp0"
if exist "application\CampusVision-Server.exe" (
  "application\CampusVision-Server.exe" export-cert
) else (
  python backend\portable.py export-cert
)
pause
