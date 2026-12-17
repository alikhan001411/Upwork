@echo off
title GigForge Desktop Tool
cd /d "%~dp0"
echo ============================================
echo   Starting GigForge Desktop Browser Tool...
echo ============================================
echo.
where node >nul 2>nul
if %ERRORLEVEL%==0 (
    echo Starting local server with Node.js...
    start "" "http://127.0.0.1:4321"
    node "%~dp0desktop-tool\server.mjs"
    goto :eof
)
where python >nul 2>nul
if %ERRORLEVEL%==0 (
    echo Starting local server with Python...
    start "" "http://127.0.0.1:4321"
    python "%~dp0desktop-tool\server.py"
    goto :eof
)
echo Starting built-in Windows PowerShell server...
start "" "http://127.0.0.1:4321"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0desktop-tool\server.ps1"
pause
