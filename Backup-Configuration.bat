@echo off
setlocal
set "CV_ROOT=%~dp0"
if "%CV_ROOT:~-1%"=="\" set "CV_ROOT=%CV_ROOT:~0,-1%"
powershell -NoProfile -Command "$dt = Get-Date -Format 'yyyy-MM-dd-HHmmss'; $dest = Join-Path '%CV_ROOT%\data\backups' \"CampusVision-Backup-$dt.zip\"; New-Item -ItemType Directory -Force -Path '%CV_ROOT%\data\backups' | Out-Null; Compress-Archive -Path '%CV_ROOT%\data\database\*','%CV_ROOT%\data\configuration\*','%CV_ROOT%\data\security\*' -DestinationPath $dest -Force; Write-Host '[OK] Backup created:' $dest"
pause
