@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 请先安装 Node.js 22.13 或更高版本，推荐 Node.js 24 LTS。
  pause
  exit /b 1
)
node server\index.js
pause
