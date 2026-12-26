@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Please install Node.js 22 or newer from https://nodejs.org & pause & exit /b)
start "" http://localhost:3000
node --no-warnings server\server.mjs
pause
