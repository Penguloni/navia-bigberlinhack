@echo off
chcp 65001 >nul
title Navia Pitch
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Deck trotzdem per Doppelklick auf index.html oeffnen.
  start "" "%~dp0index.html"
  pause
  exit /b 0
)
rem Live-Demo: Die Hackathon-App muss auf Port 3333 laufen (NAVIA STARTEN.bat). Der alte Demo-Ordner wird nicht mehr gestartet.
powershell -NoProfile -Command "try { (New-Object Net.Sockets.TcpClient('127.0.0.1',3333)).Close(); exit 0 } catch { exit 1 }"
if errorlevel 1 echo Hinweis: Die Navia-App laeuft nicht. Fuer die Live-Demo zuerst NAVIA STARTEN.bat starten.
rem Deck nach 2 Sekunden in Edge oeffnen (F druecken fuer Vollbild)
start "" /min cmd /c "timeout /t 2 /nobreak >nul & start "" msedge --new-window http://localhost:3344/"
node server.js
pause
