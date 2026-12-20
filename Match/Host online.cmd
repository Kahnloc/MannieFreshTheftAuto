@echo off
setlocal
title Breakline - Online match
cd /d "%~dp0"
if exist "runtime\node.exe" (
  "runtime\node.exe" online.mjs
) else (
  node online.mjs
)
if errorlevel 1 pause
