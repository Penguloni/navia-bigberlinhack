# Navia Pitch-Deck: Kurzanleitung

## Öffnen
- **Am Pitch-Tag (empfohlen):** Zuerst die Navia-App starten (`NAVIA STARTEN.bat`, Port 3333), dann Doppelklick auf `start-pitch.bat`. Das startet den Deck-Server (Port 3344) und öffnet Edge auf `http://localhost:3344`. Dann **F** für Vollbild.
- **Ohne Server:** Doppelklick auf `index.html`. Video, Renders und alle Folien laufen offline. Nur die Live-Demo-Folie erkennt die Demo so nicht von selbst: dort **D** drücken, dann zeigt sie die Demo live (wenn die Navia-App läuft). Neue Farben aus `farben.json` liest nur der Server.
- Kein Internet nötig: Schriften, Bilder und Code liegen im Ordner.

## Tasten
| Taste | Wirkung |
|---|---|
| Pfeil rechts, Bild runter, Leertaste, Enter (Klicker) | weiter. Auf Folie 1: Video starten |
| Pfeil links, Bild hoch (Klicker) | zurück |
| F | Vollbild an/aus |
| L | Sprache Deutsch / Englisch |
| A | in den Anhang springen (TAM/SAM/SOM, Unit Economics), noch mal A: zurück zu "Danke" |
| B oder Punkt | Bildschirm schwarz (nächste Taste holt ihn zurück) |
| 1 bis 9, 0 | direkt zu Folie 1 bis 9, 0 = Folie 10 |
| R | auf der Demo-Folie: Demo neu laden |
| O | Live-Demo `/demo` in eigenem Fenster öffnen (falls das Mikrofon im Deck nicht geht) |

Nach "Danke" bleibt der Klicker stehen, damit niemand aus Versehen in den Anhang klickt.

**Wichtig auf der Demo-Folie:** Wer in die Demo klickt, steuert Navia (Knopf halten oder Leertaste = Sprechen, 1 bis 5 = Demo-Sätze). Bild runter und Bild hoch am Klicker blättern trotzdem weiter. Beim Verlassen der Folie wird die Demo entladen, damit Navia nicht in andere Folien hineinspricht. Der Zustand auf dem Server bleibt erhalten.

## Folien (Pitch v7, 26.11.2026, 22 Uhr, Finale 5 Minuten)
Wenig Text, Icons (Lucide, `icons.js`), echte Partner-Logos (`partner-logos.js`). Intro-Video mit deutschen und englischen Untertiteln (`..\video\navia-intro-en.mp4`, das Original bleibt als Ersatz). Ein Claim vom Video bis zur Danke-Folie: „Damit niemand allein ist.“ / „So nobody has to be alone.“
Hauptteil (Skript in `..\pitch-skript.md`):
1. Intro-Video
2. Problem
3. Lösung: Produktfoto, vier Kacheln, Abo-Zeile
4. Die Familien-App: vier Kern-Screens auf Abendpflaume (`assets\screens\`)
5. **Live-Demo als ganze Folie** (`localhost:3333/demo`). Direkt hineinklicken; der Klicker blättert trotzdem weiter. R lädt neu.
6. So funktioniert Navia (nur Logos und je ein Wort)
7. Offline (Messwerte in `daten.js` unter `MESSUNG`)
8. Wettbewerb, mit Heim-Vergleich (vdek, 3.364 € im Monat)
9. Preise (Go-to-Market sagt Lean dazu in einem Satz)
10. Team
11. Nächster Schritt
12. Danke

Anhang (Taste A): Familie und Datenschutz, Roadmap, Was Ingrid sagt und was Anna sieht, Go-to-Market, Partner-Technik mit allen 7 Logos, Medikamente, Personalisierung, Ausblick, Markt, Unit Economics.

Sprache: Das Deck startet jetzt auf Englisch. L wechselt. Hat der Browser früher Deutsch gespeichert, einmal L drücken.

## Intro-Video tauschen
Das Deck nimmt zuerst `hackathon-navia\video\navia-intro.mp4` (das fertige Video des Video-Helfers). Fehlt es, spielt es den Platzhalter `pitch-deck\video\navia-intro.mp4`. Neues Video also einfach unter `hackathon-navia\video\navia-intro.mp4` speichern. Format: MP4 (H.264, AAC), am besten 1920×1080.

## Logo tauschen
Elinas Logo als `pitch-deck\logo.svg` speichern (Datei überschreiben). Es erscheint auf dem Startbild, oben rechts auf jeder Folie und groß auf "Danke".

## Deck-Farben tauschen
Nur `pitch-deck\farben.css` öffnen und die Werte rechts ersetzen (`--grund`, `--akzent`, `--akzent2` usw.). Die Namen links bleiben gleich. Die Deck-Farben sind neutral warm und hängen nicht an den Gerätefarben.

## Gerätefarben und Renders (Säule)
- `pitch-deck\geraete.js`: Liste `saeule` mit id, Name (de/en) und Farbpunkt. Bilder: `renders\saeule\<id>-front.png`. Einträge ohne Bild fallen weg.
- Über den Server liest das Deck zusätzlich `renders\saeule\farben.json` (Felder `id`, `name`, `hex_koerper`). Neue Farben dort erscheinen ohne Code-Änderung.
- `zuschnitt` in `geraete.js` schneidet den grauen Schattenboden der PNGs weg. Ändert sich der Bildausschnitt der Renders, dort nachstellen.
- Gibt es ein Wandbild der Säule: Pfad bei `wandSaeule` eintragen, dann erscheint der Knopf "An der Wand" wieder.

## Texte und Zahlen
- Alle Folientexte stehen in `pitch-deck\texte.js`, je einmal Deutsch (`de`) und Englisch (`en`).
- Margen auf der Anhang-Folie Unit Economics: `window.ZAHLEN` in `texte.js` (Schlüssel `ue.t1a` bis `ue.t4b`), Herleitung in `..\preismodell.md`.
- Use of Funds: Folie ist auskommentiert, Prozente stehen weiter bei `window.FUNDS` (Platzhalter). Einen Pre-Seed-Betrag gibt es im Deck nicht mehr.

## Screenshots
`screenshots\` enthält jede Folie in 1920×1080, Deutsch und Englisch (`-en`), dazu `uebersicht.jpg` und `uebersicht-en.jpg` als Raster.
