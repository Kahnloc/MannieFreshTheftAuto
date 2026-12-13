@echo off
setlocal
title Breakline - Online match with six bots
cd /d "%~dp0"
if exist "runtime\node.exe" (
  "runtime\node.exe" online.mjs --bots
) else (
  node online.mjs --bots
)
if errorlevel 1 pause
