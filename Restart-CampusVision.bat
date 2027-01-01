@echo off
call "%~dp0Stop-CampusVision.bat"
timeout /t 2 /nobreak >nul
call "%~dp0Start-CampusVision.bat"
