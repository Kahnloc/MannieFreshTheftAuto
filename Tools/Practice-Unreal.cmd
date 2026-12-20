@echo off
setlocal
title Breakline - Local Unreal practice
cd /d "%~dp0.."
if exist "Match\runtime\node.exe" (
  "Match\runtime\node.exe" "Tools\Practice-Unreal.mjs"
) else (
  node "Tools\Practice-Unreal.mjs"
)
if errorlevel 1 pause
