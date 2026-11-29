@echo off
rem Windows Mail Look - install the theme (a portable Thunderbird is found automatically)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" %*
pause
