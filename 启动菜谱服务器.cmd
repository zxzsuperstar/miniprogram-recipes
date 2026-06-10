@echo off
title Recipe Sync Server
cd /d "%~dp0"
set "ROOT=%~dp0"
node "%ROOT%server\toggle-server.js"
echo.
pause
