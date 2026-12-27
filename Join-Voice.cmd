@echo off
cd /d "%~dp0"
set /p "GAME_ADDRESS=Host LAN or Radmin IPv4 address (numbers and dots only): "
node server\guest.js
pause
