@echo off
setlocal
set "CV_ROOT=%~dp0"
if "%CV_ROOT:~-1%"=="\" set "CV_ROOT=%CV_ROOT:~0,-1%"
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $startup = [Environment]::GetFolderPath('Startup'); $s = $ws.CreateShortcut($startup + '\Campus Vision.lnk'); $s.TargetPath = '%CV_ROOT%\Start-CampusVision.bat'; $s.WorkingDirectory = '%CV_ROOT%'; $s.Save(); Write-Host '[OK] Auto-start enabled on Windows sign-in.'"
pause
