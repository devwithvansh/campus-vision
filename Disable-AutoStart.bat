@echo off
powershell -NoProfile -Command "$p = Join-Path ([Environment]::GetFolderPath('Startup')) 'Campus Vision.lnk'; if (Test-Path $p) { Remove-Item $p -Force; Write-Host '[OK] Auto-start disabled.' } else { Write-Host '[INFO] Auto-start was not enabled.' }"
pause
