@echo off
REM Startet das Pitch-Deck (Port 3344) und oeffnet es in Edge. Navia selbst laeuft ueber NAVIA STARTEN.bat.
cd /d "%~dp0pitch\deck"
call start-pitch.bat
