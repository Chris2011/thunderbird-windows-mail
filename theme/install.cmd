@echo off
rem Windows Mail Look - Theme installieren (portables Thunderbird wird automatisch gefunden)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
pause
