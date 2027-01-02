@echo off
setlocal
cd /d "%~dp0"
echo Note: Modifying Windows Firewall rules may require Run as Administrator.
if exist "application\CampusVision-Server.exe" (
  "application\CampusVision-Server.exe" firewall
) else (
  python backend\portable.py firewall
)
pause
