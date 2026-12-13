@echo off
setlocal
title Breakline - Port Sol
cd /d "%~dp0"
"Match\runtime\node.exe" "Native.mjs"
if errorlevel 1 pause
