# Navia: Hinweise für Claude

Navia ist ein Sprachbegleiter für ältere Menschen, die allein leben (BIG BERLIN HACK, 28. und 29.11.2026).
Team: Lean Zuschlag (Produkt, Bau) und Elina (Design), beide CODE University Berlin.

## Wer macht was (damit wir uns nicht in die Quere kommen)
- **Elina: Design.** `public/css/`, Aufbau und Texte der Seiten (`public/*.html`), Bilder, Icons, Farben. Ihre Änderungen gehen vor, wenn es um Aussehen geht.
- **Lean (mit Claude): Logik, Backend, Sicherheit.** `server.js`, `lib/`, `public/js/` (Verhalten), `eval/`, `distil/`, `modell/`.
- Vor jedem Push `git pull --rebase`. Kleine Commits mit klarer Nachricht. Wer an einer fremden Datei etwas ändern muss, schreibt es in die Commit-Nachricht.

## So arbeitest du hier
- Einfacher Code mit **deutschen Kommentaren**, Schritt für Schritt verständlich. Keine npm-Pakete ohne guten Grund. Einzige Ausnahme: `@ai-coustics/aic-sdk` (optional, Pflicht für den Track "Voice AI that works in the wild"); ohne das Paket läuft alles wie vorher.
- Oberflächen auf **Englisch** (Jury), Deutsch über `?lang=de`. Alle Texte stehen in `public/js/gemeinsam.js`, feste Sätze von Navia in `lib/sprache.js`.
- Design: Farben und Schriften wie in `public/css/app.css` und `public/css/navia.css` (Creme, Salbei, Rost, Braun, Gerät in Abendpflaume; Source Serif für Titel, Manrope für Text). Die Familien-App folgt den App-Screens aus dem Pitch.
- Datenschutz ist Teil des Produkts: gespeichert werden nur Labels mit Uhrzeit, nie Gesprächsinhalte.
- Schlüssel stehen nur in `schluessel.txt` (nicht im Repo). Nie Schlüssel committen, nie in Chats schreiben.
- Keine Gedankenstriche (– oder —) in Texten.

## Starten und testen
- `node server.js`, dann `http://localhost:3333/demo`. Windows: `NAVIA STARTEN.bat`.
- Ohne Schlüssel läuft alles im Ersatzmodus (siehe README).
- Vergleich des Sicherheitsmodells: `node eval/vergleich.js`.

## Wichtig für die Abgabe
- Repo wird vor Sonntag 14:00 öffentlich. Commits nur mit echten Zeitstempeln, nichts zurückdatieren.
- Was vor dem Hackathon entstand, steht ehrlich in `docs/planung/` und `material/` und im README.
