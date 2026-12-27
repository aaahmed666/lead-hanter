@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
set "TARGET=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\lead-hunter.cmd"
if /i "%~1"=="off" (del "%TARGET%" 2>nul & echo Off. & exit /b 0)
> "%TARGET%" echo @start "" /min "%~dp0start-windows.cmd"
echo On: lead-hunter opens when you sign in to Windows.
echo To turn it off, delete: "%TARGET%"
pause
