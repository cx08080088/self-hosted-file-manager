@echo off
chcp 65001 >nul
color 0c
title File Manager System - Stop Service
cls

echo ========================================
echo     Stop File Manager System
echo ========================================
echo.

REM ?????Node????
echo Checking for running Node.js processes...
tasklist /fi "imagename eq node.exe" 2>nul | find /i "node.exe"
if %errorlevel% neq 0 (
    echo.
    echo No Node.js processes found
    echo.
    pause
    exit /b 0
)

echo.
echo Stopping Node.js processes...
taskkill /f /im node.exe >nul 2>&1

if %errorlevel% equ 0 (
    echo Success: All Node.js processes stopped
) else (
    echo Warning: Failed to stop some processes
)

echo.
pause
