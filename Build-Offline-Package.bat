@echo off
setlocal
cd /d "%~dp0"
echo [1] Fresh    [2] Migration    [3] Update    [4] Verify ZIPs    [5] Exit
choice /c 12345
if errorlevel 5 exit /b
if errorlevel 4 (set "MODE=verify") else if errorlevel 3 (set "MODE=update") else if errorlevel 2 (set "MODE=migration") else set "MODE=fresh"
if not exist ".venv\Scripts\python.exe" python -m venv .venv
".venv\Scripts\python.exe" -m pip install -r backend\requirements.txt || goto fail
".venv\Scripts\python.exe" deployment\scripts\build_offline_package.py --mode %MODE% || goto fail
pause
exit /b 0
:fail
echo Build failed. Do not deploy.
pause
exit /b 1
