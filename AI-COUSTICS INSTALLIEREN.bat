@echo off
REM ai-coustics SDK installieren (saeubert den Ton gegen Fernseher und Laerm). Einmal doppelklicken.
cd /d "%~dp0"
echo Installiere ai-coustics ...
call npm install @ai-coustics/aic-sdk --no-fund --no-audit
echo.
echo Fertig. Jetzt AIC_SDK_LICENSE=... in schluessel.txt eintragen und NAVIA STARTEN doppelklicken.
pause
