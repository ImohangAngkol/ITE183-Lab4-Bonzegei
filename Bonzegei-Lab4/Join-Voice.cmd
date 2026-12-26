@echo off
cd /d "%~dp0"
set /p "GAME_ADDRESS=Host LAN or Radmin IPv4 address (numbers and dots only): "
node -e "process.argv[2]=process.env.GAME_ADDRESS?.trim();require('./server/guest.js')"
pause
