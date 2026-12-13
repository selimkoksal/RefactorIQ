@echo off
rem Starts RefactorIQ (see Scripts\Start.ps1 for options, e.g. Start.cmd -Dev).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Scripts\Start.ps1" %*
if errorlevel 1 pause
