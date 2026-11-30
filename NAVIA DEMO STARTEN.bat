@echo off
REM Navia fuer eine Vorfuehrung starten: Familien-App ohne SMS-Login.
REM Gilt nur fuer Aufrufe von diesem Rechner selbst (localhost). Handys und andere Geraete brauchen weiter den Code.
REM Fuer den normalen Betrieb mit Login: "NAVIA STARTEN.bat" nehmen.
cd /d "%~dp0"
set "LOKAL_OHNE_LOGIN=ja"
call "NAVIA STARTEN.bat"
