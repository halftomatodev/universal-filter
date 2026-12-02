@echo off
rem Start the dev server. Double-click, or run .\dev.cmd in a terminal.
cd /d "%~dp0"
if not exist node_modules call npm.cmd install
call npm.cmd run dev -- --open
