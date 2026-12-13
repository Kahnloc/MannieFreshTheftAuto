@echo off
setlocal
title Breakline - Port Sol
cd /d "%~dp0"
if exist "runtime\node.exe" (
  "runtime\node.exe" "server.mjs" --lan --bots=6 --open
) else (
  node "server.mjs" --lan --bots=6 --open
)
if errorlevel 1 (
  echo.
  echo Could not launch. Close other Breakline host windows and try again.
  echo If Node is missing, use the portable ZIP from Dist.
  pause
)

