@echo off
chcp 65001 >nul
REM Oma-Test: eine echte aeltere Person redet ueber einen geheimen Link mit Navia (Handy oder Tablet).
REM Eigene Daten in "daten-test", nichts aus Ingrids Geschichte, keine Tabletten-Erinnerungen.
REM Von aussen ist nur die Navia-Seite erreichbar, nie die Familien-App, die Demo oder der Pruefstand.
REM Notfall-SMS und Anruf gehen an die Nummer aus schluessel.txt (ANNA_TELEFON).
cd /d "%~dp0"
set "OMANAME="
set /p OMANAME=Wie heisst die Person, die testet (Vorname)? 
if "%OMANAME%"=="" set "OMANAME=Oma"
set "OMA_TEST=ja"
set "SENIOR_NAME=%OMANAME%"
set "FAMILIE_NAME=Lean"
set "FAMILIE_ROLLE=grandson"
set "DATEN_ORDNER=daten-test"
set "SPRACHE=de"
set "LOKAL_OHNE_LOGIN=ja"
echo.
echo So bekommt sie den Link:
echo  1. In VS Code unten auf "Ports", dann "Forward a Port" und 3333 eingeben.
echo  2. Mit GitHub anmelden. Rechtsklick auf den Port, "Port Visibility", "Public".
echo  3. Adresse kopieren und den Teil /oma?k=... aus diesem Fenster anhaengen.
echo  4. Erst selbst auf dem Handy testen. Microsoft zeigt einmal eine Warnseite, dort "Continue".
echo  5. Nach dem Test den Port in VS Code wieder schliessen. Der Link gilt hoechstens 6 Stunden.
echo.
call "NAVIA STARTEN.bat"
