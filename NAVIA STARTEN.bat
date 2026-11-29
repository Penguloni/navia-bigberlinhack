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
REM Offline-Sicherheitsmodell (distil labs): liegt es noch im Download-Ordner, hierher holen.
REM Nur genau das gepruefte Modell (SHA-256 wie in tools/modell_holen.sh), sonst wird nichts uebernommen.
set "MODELL_SHA=ea8767b28909bdea569456eb00000c3ec25d178a4c4601b8e96464ad8c8c45f6"
if not exist "modell" mkdir "modell"
if not exist "modell\navia-sicherheit.gguf" if exist "%USERPROFILE%\Downloads\navia-sicherheit.gguf" (
  set "NAVIA_DATEI=%USERPROFILE%\Downloads\navia-sicherheit.gguf"
  powershell -NoProfile -Command "if ((Get-FileHash -Algorithm SHA256 -LiteralPath $env:NAVIA_DATEI).Hash -ieq $env:MODELL_SHA) { exit 0 } else { exit 1 }"
  if errorlevel 1 (
    echo Das Modell im Download-Ordner passt nicht zur geprueften Pruefsumme und wird NICHT verwendet.
  ) else (
    echo Hole navia-sicherheit.gguf aus dem Download-Ordner...
    move "%USERPROFILE%\Downloads\navia-sicherheit.gguf" "modell\navia-sicherheit.gguf" >nul
  )
)
REM ...und in Ollama anlegen, falls es dort noch fehlt
REM Frisch installiertes Ollama ist evtl. noch nicht im PATH: Standardordner dazunehmen
if exist "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" set "PATH=%PATH%;%LOCALAPPDATA%\Programs\Ollama"
where ollama >nul 2>nul
if errorlevel 1 (
  echo Ollama fehlt: Navia nutzt dann die Stichwortliste. Installieren: https://ollama.com/download/windows
) else (
  REM Laeuft der Ollama-Dienst noch nicht, kurz im Hintergrund starten
  ollama list >nul 2>nul
  if errorlevel 1 (
    start "" /min ollama serve
    timeout /t 5 >nul
  )
  ollama list | findstr /i "navia-sicherheit" >nul
  if errorlevel 1 if exist "modell\navia-sicherheit.gguf" (
    REM Vor dem Anlegen in Ollama die Pruefsumme kontrollieren: nur das gepruefte Modell darf Notfaelle erkennen
    set "NAVIA_DATEI=%CD%\modell\navia-sicherheit.gguf"
    powershell -NoProfile -Command "if ((Get-FileHash -Algorithm SHA256 -LiteralPath $env:NAVIA_DATEI).Hash -ieq $env:MODELL_SHA) { exit 0 } else { exit 1 }"
    if errorlevel 1 (
      echo Pruefsumme des Modells passt nicht: Navia nutzt die Stichwortliste.
    ) else (
      echo Lege das Navia-Modell in Ollama an...
      pushd modell
      ollama create navia-sicherheit -f Modelfile
      popd
    )
  )
)
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3333/demo"
REM --watch: Aendert sich eine Programmdatei (z.B. nach einem Update), startet Navia von selbst neu
node --watch server.js
pause
