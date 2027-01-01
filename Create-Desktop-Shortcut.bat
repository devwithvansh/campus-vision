@echo off
setlocal
set "CV_ROOT=%~dp0"
if "%CV_ROOT:~-1%"=="\" set "CV_ROOT=%CV_ROOT:~0,-1%"
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut([Environment]::GetFolderPath('Desktop') + '\Campus Vision.lnk'); $s.TargetPath = '%CV_ROOT%\Start-CampusVision.bat'; $s.WorkingDirectory = '%CV_ROOT%'; $s.Description = 'Campus Vision Centralized Camera Monitoring'; $s.Save(); Write-Host '[OK] Desktop shortcut created: Campus Vision'"
pause
