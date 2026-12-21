@echo off
chcp 65001 >nul
cd /d "%~dp0"
if exist "ChronoBookSync.exe" (
  "ChronoBookSync.exe" %*
) else (
  echo ChronoBookSync.exe not found.
  pause
)
