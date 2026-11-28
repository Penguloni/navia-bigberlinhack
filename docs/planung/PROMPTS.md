# Navia: Bau-Prompts für Samstag

Für Claude Code (Terminal oder Cloud-Session) im neuen Repo. Reihenfolge einhalten, nach jedem Block testen und committen.

**Empfehlung Werkzeug:** Claude Code, nicht Codex. Grund: viele Dateien, Browser-Tests mit Screenshots und Partner-SDKs mit wechselnder Doku; Claude Code kann Doku nachlesen und die Seiten selbst im Browser prüfen.

**Vor jedem Block:**
- `/clear` (frischer Kontext pro Block, die Spezifikation liegt im Repo)
- Plan-Modus mit Shift+Tab, Plan kurz prüfen, dann ausführen
- `/effort high` für Block 1 bis 3, Block 4 reicht normal
- Am Ende jedes Blocks: `/compact`, falls der Block weiterläuft

---

## Block 1: Gerät und Gespräch (Sa 10:30)
```
ultrathink. Lies docs/SPEZIFIKATION.md und material/. Baue einen Express-Server (Port 3333, Node 20+, CommonJS) und die Seite /navia genau nach der Spezifikation:
- .env mit dotenv, konfig.js meldet je Partner echt oder Ersatz, GET /api/info
- Gradium STT und TTS (EU-Basis https://eu.api.gradium.ai/api, Header x-api-key). Prüfe die aktuelle Gradium-Doku, bevor du Endpunkte schreibst. Ersatz: Chrome-Spracherkennung (en-US, mit ?lang=de de-DE) und speechSynthesis
- Gemini über @google/genai, neuestes Flash-Modell per models.list, Familienprofil als Systemanweisung (warm, duzen, höchstens zwei Sätze plus Frage, ehrlich KI, keine Medizin, antwortet in der Sprache des letzten Satzes). Ersatz: Antworten nach Stichworten aus dem Profil, deutsch und englisch
- Alle Texte der Oberfläche auf Englisch, Deutsch per ?lang=de; feste Sätze von Navia zweisprachig (siehe Abschnitt Sprache)
- Sicherheit zunächst nur mit Regeln (Ollama kommt in Block 3), POST /api/satz mit Ablauf aus der Spezifikation
- Gerät-UI: Lichtring-Zustände, Knopf halten oder Leertaste, Untertitel, Demo-Leiste mit Tasten 1 bis 5 (englische Demo-Sätze aus der Spezifikation)
Code sehr einfach, deutsche Kommentare, keine Gedankenstriche in Texten. Danach headless testen (Screenshot von /navia, alle 5 Demo-Sätze) und ein kurzes Selbsttest-Skript unter eval/selbsttest.js.
```

## Block 2: Familien-App und Demo (Sa 12:30)
```
Lies docs/SPEZIFIKATION.md, Abschnitte Familien-App und Demo. Baue:
- 2FA mit Vonage Verify v2 (@vonage/server-sdk, verify2.newRequest mit channel sms, checkCode). Prüfe die aktuelle SDK-Doku. Ersatz: zufälliger 6-stelliger Code, den die App als simulierte SMS zeigt (klar als Demo markiert), Token nach Login
- Status in ClickHouse (@clickhouse/client, Tabelle navia_events, nur Etikett und Uhrzeit), Ersatz Arbeitsspeicher; GET /api/status nur mit Token
- /app als installierbare Web-App: manifest.webmanifest, sw.js ohne Cache, Icons aus material/marke; Heute-Seite mit großem Zustand, zwei Kacheln, Gesprächsidee, Zeitleiste, Texte englisch wie in material/app-screens/; am Laptop im Handy-Rahmen
- /demo: Gerät links, Handy-Rahmen mit /app rechts
Danach mit Playwright durchspielen: Login über die Demo-SMS, Tablette, Sturz, und Screenshots aller Zustände ablegen.
```

## Block 3: Offline-Modell mit distil labs (Sa 14:30)
```
ultrathink. Lies material/job_description.json, material/train.csv, material/test.csv und die aktuelle distil-labs-Doku für den Hackathon (Track Going Offline). Lege model/ an (config.yaml, job_description.json, train.csv, README mit genauen Schritten) und starte das Training über die distil CLI. Während es läuft:
- Sicherheit: erst Ollama (/api/generate, Modell navia-sicherheit, temperature 0), sonst Regeln; Quelle und Millisekunden zurückgeben
- eval/eval.js: test.csv (deutsch und englisch) gegen Basismodell gleicher Größe, Navia-Modell, Gemini und Regeln; Treffer gesamt und je Sprache, Antwortzeit, verpasste Notfälle, Fehlalarme nach eval/ergebnisse.md
Wenn das Training fertig ist: Modell nach Ollama, eval laufen lassen, Ergebnis committen.
```

## Block 4: Rest (Sa 18:00)
```
Lies docs/SPEZIFIKATION.md. Ergänze:
- Tavily (@tavily/core, topic news, 3 Treffer) für Fragen nach Neuem und Wetter; Ersatz Google-News-RSS Berlin und Open-Meteo
- Vonage Voice: Notruf an ANNA_TELEFON, Ansage in der Gesprächssprache (NCCO talk en-GB oder de-DE); Ersatz Protokoll
- Offline-Schalter: Gemini und Tavily aus, Sicherheit läuft weiter, Notruf wird gemerkt und beim Zurückschalten nachgeholt
- Erinnerung 18:00, +30 Min. Nachfrage, nach 60 Min. Status „Tablette offen“
Dann README nach docs/README-VORLAGE.md, .env.example, LICENSE (MIT), docs/partner.md, docs/security.md.
```

## Sonntag
```
Lass eval/eval.js laufen, trage die Werte in pitch-deck/daten.js unter MESSUNG ein, nimm Screenshots und ein kurzes GIF der /demo für das README auf. Prüfe das README gegen die Abgaberegeln (öffentliches Repo, README, Doku, mindestens 4 Partner).
```
