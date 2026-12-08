@echo off
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js 24 or newer is required. Install it, then open this file again.
  pause
  exit /b 1
)
if /i "%~1"=="--private" (
  node "%~dp0desktop\server.mjs" --open %*
) else if /i "%~1"=="--preview" (
  node "%~dp0desktop\server.mjs" --open
) else (
  echo For the separate local private notebook, use Start-THIS-LIFE.cmd --private.
  node "%~dp0desktop\phone-workbench.mjs" --open %*
)
if errorlevel 1 pause
