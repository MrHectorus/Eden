@echo off
curl.exe --noproxy "*" --silent --fail --head --max-time 2 http://127.0.0.1:18932/scripts/extensions/third-party/phase-one-navigation/manifest.json >nul
if not errorlevel 1 (
    start "" "http://127.0.0.1:18932/"
    exit /b 0
)
node "%~dp0start.mjs" --open
if errorlevel 1 pause
