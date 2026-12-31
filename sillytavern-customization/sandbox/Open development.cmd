@echo off
setlocal
set "port="
for /f "delims=" %%b in ('git -C "%~dp0." branch --show-current') do (
    if "%%b"=="eden/classic" set "port=18934"
    if "%%b"=="eden/gallery" set "port=18935"
)
if defined port (
    curl.exe --noproxy "*" --silent --fail --head --max-time 2 http://127.0.0.1:%port%/scripts/extensions/third-party/phase-one-navigation/startup.js >nul
    if not errorlevel 1 (
        start "" "http://127.0.0.1:%port%/"
        exit /b 0
    )
)
node "%~dp0start.mjs" --dev --open
if errorlevel 1 pause
