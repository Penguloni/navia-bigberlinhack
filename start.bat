@echo off
REM Navia starten: Doppelklick auf diese Datei
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js fehlt. Bitte von https://nodejs.org installieren.
  pause
  exit /b
)
if not exist ".env" (
  copy ".env.beispiel" ".env" >nul
  echo .env wurde angelegt. Bitte die Schluessel eintragen.
  notepad ".env"
)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000"
node server.js
pause
