@echo off
node "%~dp0start.mjs" --dev --open
if errorlevel 1 pause
