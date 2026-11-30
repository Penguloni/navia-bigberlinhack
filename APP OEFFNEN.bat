@echo off
REM Oeffnet die Familien-App in einem eigenen Fenster in Handy-Groesse (z.B. neben dem Geraet).
REM Navia muss laufen (NAVIA STARTEN.bat oder NAVIA DEMO STARTEN.bat).
start "" msedge --new-window --app=http://localhost:3333/app --window-size=430,900 --window-position=1060,30
