@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
title lead-hunter
where node >nul 2>nul || (echo Install Node.js 22 from https://nodejs.org then open this file again. & pause & exit /b 1)
node run\launch.mjs
if errorlevel 1 pause
