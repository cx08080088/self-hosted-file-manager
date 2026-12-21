@echo off
chcp 65001 >nul
color 0a
title File Manager System - Start Service
cls

echo ========================================
echo     File Manager System v1.0.0
echo ========================================
echo.

REM ?????????
netstat -ano | findstr ":3001" >nul
if %errorlevel% equ 0 (
    echo Warning: Port 3001 is already in use
    echo.
    echo Stopping existing processes...
    taskkill /f /im node.exe >nul 2>&1
    timeout /t 2 /nobreak >nul
)

echo Starting File Manager System...
echo.

REM ?????
start "File Manager System" cmd /k "node app.js"

echo.
echo ========================================
echo Starting service in new window...
echo ========================================
echo.
echo Access URLs:
echo   - HTTP:  http://localhost:3001
echo   - HTTPS: https://localhost:3443
echo.
echo Default accounts:
echo   - admin / admin123 (Administrator)
echo   - guest / 123456 (Guest - Read-only)
echo.
echo Press any key to close this window...
pause >nul
