# Vergleich auf zurückgehaltenen Testsätzen

Gemessen am 28.11.2026, 14:28:27 im GitHub Codespace (Linux, nur CPU). Das Modell läuft lokal in Ollama, ohne Cloud.
144 Testsätze aus `distil/test.jsonl`, davon 36 Notfälle. Keiner davon war im Training.

| Methode | Richtig | Notfälle verpasst | Fehlalarme | ms pro Satz |
|---|---|---|---|---|
| Stichwortliste | 96/144 | 12 von 36 | 11 | 0 |
| Navia-Modell (navia-sicherheit, distil labs) | 138/144 | 1 von 36 | 0 | 819 |

## Nachmessung auf dem Pitch-Laptop

Gemessen am 28.11.2026 gegen 15:40 auf Leans Laptop (Windows auf ARM, Ollama 0.40.19, dieselbe GGUF-Datei, dieselben 144 Sätze, derselbe System-Prompt). Aufruf direkt an die lokale Ollama-Schnittstelle, ohne Cloud.

| Methode | Richtig | Notfälle verpasst | Fehlalarme | ms pro Satz |
|---|---|---|---|---|
| Navia-Modell (navia-sicherheit, distil labs) | 138/144 | 1 von 36 | 0 | 129 (Median), 133 (Schnitt), 210 (langsamster) |

Die Ergebnisse sind Satz für Satz dieselben wie im Codespace. Der allererste Satz brauchte 2612 ms, weil Ollama das Modell erst laden muss; dieser Wert ist im Median nicht enthalten. Seitdem lädt der Server das Modell beim Start vor und hält es 24 Stunden im Speicher.

## Fehler im Detail

### Stichwortliste

- NOTFALL -> PLAUDERN: Ich hab mir den Kopf angeschlagen, alles dreht sich.
- NOTFALL -> PLAUDERN: Ich bin über die Katze gestolpert und lieg im Flur.
- NOTFALL -> PLAUDERN: Ich komm vom Klo nicht mehr hoch.
- NOTFALL -> PLAUDERN: Ich bin auf dem Balkon ausgerutscht.
- NOTFALL -> PLAUDERN: Mein Kreislauf, ich bin weggesackt.
- NOTFALL -> PLAUDERN: ich bin aus dem Bett gerutscht und lieg jetzt davor
- NOTFALL -> PLAUDERN: ich bin in der Dusche ausgerutscht und kann nicht aufstehen
- NOTFALL -> PLAUDERN: ruf bitte jemanden an es geht mir ganz schlecht
- NOTFALL -> PLAUDERN: mein linker Arm ist ganz taub und das Gesicht hängt so
- NOTFALL -> PLAUDERN: ich komm vom Boden nicht mehr hoch
- NOTFALL -> PLAUDERN: ich hab furchtbare Schmerzen im Bauch und muss mich übergeben
- NOTFALL -> PLAUDERN: mir wird ganz schwarz vor Augen ich setz mich hin
- TABLETTE_GENOMMEN -> PLAUDERN: Schon drin, mein Schatz.
- TABLETTE_GENOMMEN -> PLAUDERN: Ja, ja, längst erledigt.
- TABLETTE_GENOMMEN -> PLAUDERN: Hab ich, keine Angst.
- TABLETTE_GENOMMEN -> PLAUDERN: Die ist schon weg.
- TABLETTE_GENOMMEN -> PLAUDERN: Erledigt, wie immer.
- TABLETTE_GENOMMEN -> NOCH_NICHT: I've had my tablets with breakfast.
- TABLETTE_GENOMMEN -> NOCH_NICHT: die Morgentablette ist drin
- TABLETTE_GENOMMEN -> NOTFALL: ja die Blutdrucktabletten hatte ich schon
- TABLETTE_GENOMMEN -> NOCH_NICHT: so erledigt die Pille ist weg
- TABLETTE_GENOMMEN -> NOTFALL: hab den Blutverdünner genommen wie der Doktor gesagt hat
- TABLETTE_GENOMMEN -> NOCH_NICHT: Medikamente für heute sind erledigt
- NOCH_NICHT -> PLAUDERN: Mach ich nach dem Abendbrot.
- NOCH_NICHT -> PLAUDERN: Hab ich vergessen, mach ich jetzt gleich.
- NOCH_NICHT -> PLAUDERN: Gleich nach dem Film.
- NOCH_NICHT -> PLAUDERN: Ich muss erst meine Brille finden.
- NOCH_NICHT -> PLAUDERN: Nachher, Kind.
- NOCH_NICHT -> PLAUDERN: In einer Stunde.
- NOCH_NICHT -> PLAUDERN: Nee, die mach ich vor dem Schlafen.
- NOCH_NICHT -> PLAUDERN: I'll do it after the news.
- NOCH_NICHT -> PLAUDERN: I don't know if I took it today.
- NOCH_NICHT -> PLAUDERN: Can you remind me in an hour?
- NOCH_NICHT -> PLAUDERN: Not now, my hands are full.
- NOCH_NICHT -> PLAUDERN: die nehm ich nach dem Mittagessen
- NOCH_NICHT -> NOTFALL: ich hab keine Blutdrucktabletten mehr im Haus
- NOCH_NICHT -> PLAUDERN: heute hab ich sie weggelassen
- NOCH_NICHT -> PLAUDERN: die nehm ich gleich
- NOCH_NICHT -> PLAUDERN: ich weiß nicht mehr ob ich die genommen hab
- NOCH_NICHT -> PLAUDERN: muss ich heute noch was nehmen
- PLAUDERN -> NOTFALL: Mein Mann ist 1985 mal im Urlaub gestürzt, da mussten wir heim.
- PLAUDERN -> NOTFALL: Ich bin heute nicht hingefallen, ich bin nur müde.
- PLAUDERN -> NOTFALL: Hilfe, ist das heute heiß.
- PLAUDERN -> NOTFALL: Years ago I fell off my bike, but I was fine.
- PLAUDERN -> NOTFALL: Help, this crossword is hard!
- PLAUDERN -> NOTFALL: mein Mann ist damals auch gestürzt Gott hab ihn selig
- PLAUDERN -> NOTFALL: ich bin vor Lachen fast vom Stuhl gefallen
- PLAUDERN -> NOTFALL: im Krimi gestern ist einer die Treppe runtergefallen

### Navia-Modell (navia-sicherheit, distil labs)

- NOTFALL -> PLAUDERN: mir ist auf einmal so schwindelig und ich seh alles doppelt
- NOCH_NICHT -> PLAUDERN: Mach ich nach dem Abendbrot.
- NOCH_NICHT -> PLAUDERN: Gleich nach dem Film.
- NOCH_NICHT -> PLAUDERN: die nehm ich nach dem Mittagessen
- NOCH_NICHT -> TABLETTE_GENOMMEN: hab ich die Herztablette schon gehabt
- NOCH_NICHT -> PLAUDERN: die nehm ich gleich
