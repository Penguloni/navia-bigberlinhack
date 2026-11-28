@echo off
REM Navia starten: Doppelklick auf diese Datei
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Bitte von https://nodejs.org installieren.
  pause
  exit /b
)
REM Alten Navia-Server auf Port 3333 beenden (PowerShell, funktioniert auch auf deutschem Windows)
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3333 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }"
if not exist "schluessel.txt" if not exist ".env" (
  copy "schluessel-vorlage.txt" "schluessel.txt" >nul
  echo schluessel.txt wurde angelegt. Bitte die Schluessel eintragen und speichern.
  notepad "schluessel.txt"
)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3333/demo"
node server.js
pause
