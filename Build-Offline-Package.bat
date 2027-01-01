@echo off
setlocal
title CAMPUS VISION - Offline Package Builder
set "CV_ROOT=%~dp0"
if "%CV_ROOT:~-1%"=="\" set "CV_ROOT=%CV_ROOT:~0,-1%"

:menu
cls
echo ==================================================
echo.
echo                 CAMPUS VISION
echo            OFFLINE PACKAGE BUILDER
echo.
echo ==================================================
echo.
echo [1] Fresh Installation Package
echo.
echo [2] Migration Package With Existing Data
echo.
echo [3] Application Update Package
echo.
echo [4] Verify Existing Offline Package
echo.
echo [5] Exit
echo.
echo ==================================================
set /p CHOICE="Enter your choice: "

if "%CHOICE%"=="1" python "%CV_ROOT%\deployment\scripts\build_offline_package.py" --mode fresh & pause & goto menu
if "%CHOICE%"=="2" python "%CV_ROOT%\deployment\scripts\build_offline_package.py" --mode migration & pause & goto menu
if "%CHOICE%"=="3" python "%CV_ROOT%\deployment\scripts\build_offline_package.py" --mode update & pause & goto menu
if "%CHOICE%"=="4" python "%CV_ROOT%\deployment\scripts\build_offline_package.py" --mode verify & pause & goto menu
if "%CHOICE%"=="5" exit /b 0
goto menu
