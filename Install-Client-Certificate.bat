@echo off
setlocal
cd /d "%~dp0"
set "CERT=%~dp0CampusVision-RootCA-PUBLIC.crt"
if not exist "%CERT%" set "CERT=%~dp0certificates\campus-vision-ca.crt"
if not exist "%CERT%" (
  echo [ERROR] Public Root CA certificate not found.
  echo Copy CampusVision-RootCA-PUBLIC.crt from the server first.
  pause
  exit /b 1
)
echo This will install the Campus Vision offline Root CA certificate into Trusted Root Certification Authorities.
echo Note: Run as Administrator if prompted.
certutil -addstore -f "Root" "%CERT%"
if errorlevel 1 (
  echo [FAIL] Certificate installation failed. Try running as Administrator.
  pause
  exit /b 1
)
echo [PASS] Certificate installed. Restart your browser to trust Campus Vision HTTPS.
pause
