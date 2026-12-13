@echo off
rem Stops RefactorIQ: only the processes and the PostgreSQL cluster started by its own scripts.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Scripts\Stop.ps1" %*
if errorlevel 1 pause
