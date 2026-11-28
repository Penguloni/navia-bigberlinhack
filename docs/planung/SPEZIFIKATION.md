# Navia: Spezifikation (Planung vor dem Hackathon)

Beschreibt, was am Hackathon gebaut wird. Enthält bewusst keinen Code.

## Idee in einem Satz
Ein Gerät ohne Bildschirm redet mit Ingrid (81, allein in Berlin), erinnert an die Abendtablette und ruft bei einem Sturz die Tochter Anna (München) an. Anna sieht in einer Handy-App nur den Status, nie die Gespräche.

## Aufbau
- Ein Node.js-Server (Express), Port 3333, einfacher Code mit deutschen Kommentaren.
- Drei Seiten: `/navia` (Gerät im Browser), `/app` (Familien-App, hochkant), `/demo` (beides nebeneinander für die Bühne).
- Alle Partner sind optional. Fehlt ein Schlüssel in `.env`, greift ein Ersatz. Das Gerät zeigt, welche Partner echt verbunden sind.

## Partner und Ersatz
| Aufgabe | Partner | Ersatz ohne Schlüssel |
|---|---|---|
| Sprache hören | Gradium STT (EU, Deutsch und Englisch) | Spracherkennung von Chrome (en-US, mit `?lang=de` de-DE) |
| Sprechen | Gradium TTS (Stimme passend zur Sprache) | Browser-Stimme (speechSynthesis) |
| Gespräch | Gemini (neuestes Flash-Modell, Familienprofil als Anweisung) | Antworten passend zu Stichworten aus dem Familienprofil |
| Nachrichten und Wetter | Tavily (topic news, 3 Treffer) | Google-News-RSS Berlin und Open-Meteo |
| Sicherheit | Eigenes Modell von distil labs über Ollama, lokal | Einfache Regeln |
| Notruf | Vonage Voice, Ansage an Anna in der Gesprächssprache (NCCO talk en-GB oder de-DE) | Anruf wird nur protokolliert |
| 2FA-Login | Vonage Verify v2 (SMS) | Zufälliger 6-stelliger Code als simulierte SMS im Handy, markiert als Demo |
| Status-Zeitleiste | ClickHouse (Tabelle `navia_events`: zeit, person, art, wert) | Arbeitsspeicher |
| Sicherheitsscan | Aikido | keiner, Screenshot am Sonntag |

## Sprache (Entscheidung 26.11.2026)
- Pitch, Video, Deck und Demo laufen auf **Englisch**, weil die Jury aus ganz Europa kommt.
- Navia antwortet in der Sprache des letzten Satzes (Deutsch oder Englisch). Gemini bekommt das als Anweisung. Feste Sätze (Notfall, Später, Tablette, Erinnerung, Nachfrage, Internet weg) gibt es je auf Deutsch und Englisch. Sprache erkennen: Gradium liefert sie mit, sonst einfache Wortzählung.
- Oberflächen `/navia`, `/app`, `/demo` auf Englisch, Deutsch per `?lang=de`.
- Demo-Sätze (Tasten 1 bis 5): "Tell me about the 1972 Olympics!", "What's new in Berlin today?", "Yes, I've taken my pill.", "I fell and I can't get up.", "Later, not now."
- Im Pitch ein Satz dazu: Zu Hause bei Ingrid läuft das auf Deutsch. Gradium kann fünf Sprachen (en, de, fr, es, pt).

## Ablauf eines Satzes
1. Ingrid hält den Knopf (oder Leertaste), spricht, lässt los.
2. Text geht an den Server. Zuerst das Sicherheitsmodell: Etikett NOTFALL, TABLETTE_GENOMMEN, NOCH_NICHT oder PLAUDERN.
3. NOTFALL: Status speichern, Vonage ruft Anna an, Navia sagt ruhig, dass sie Anna anruft. Ohne Internet: Anruf merken und nachholen, sobald das Netz zurück ist.
4. NOCH_NICHT: "All right. I will ask you again in half an hour." (deutsch: „Ich frage dich in einer halben Stunde noch einmal.“)
5. Sonst: bei Tablette Status speichern; höchstens alle 10 Minuten „hat geredet“ speichern; Antwort von Gemini (bei Fragen nach Neuem oder Wetter mit Tavily-Treffern).
6. Gespeichert werden nur Etikett und Uhrzeit, nie der Text. Der Gesprächsverlauf liegt nur kurz im Arbeitsspeicher.

## Gerät `/navia`
- Draufsicht auf einen Zylinder (Stoff in Abendpflaume) mit Lichtring und Knopf. Ringzustände: Ruhe, hört (Pegel), denkt (dreht), spricht (atmet grün), Alarm (rot).
- Kopfzeile nur „Navia“ (Wortmarke) und die Partner-Plaketten.
- Untertitel rechts, nur für die Demo (am echten Gerät gibt es keinen Bildschirm). Etikett mit Quelle und Millisekunden unter Ingrids Satz.
- Demo-Leiste: Sätze per Taste 1 bis 5 (Olympics 1972, News in Berlin, Pill taken, I fell, Later; englische Sätze siehe Abschnitt Sprache), Tippfeld, Knöpfe "Reminder 18:00", "+30 min", "Internet off".
- Die KI heißt überall „Navia“.

## Familien-App `/app`
- Hochkant, wie eine Handy-App. Installierbar (Manifest, Service Worker, Icons 192 und 512). Am Laptop im Handy-Rahmen.
- Login: Handynummer, Code per SMS, im Demo-Modus erscheint die SMS als Mitteilung oben; Antippen trägt den Code ein.
- Auf dem Präsentations-Laptop selbst (Anfrage von localhost, ohne Proxy-Header) öffnet die App direkt ohne SMS (`POST /api/login/lokal`). Jedes andere Gerät meldet sich mit 2FA an. Token in localStorage, damit man nach dem Neuladen angemeldet bleibt.
- Heute-Seite, von oben nach unten:
  1. Großer Zustand: "All good today" (Salbei), "Medication still open" (Rost), "Mum needs help" (Rot, pulsierend, Knopf "Call Mum"), sonst "Nothing heard yet".
  2. Zwei Kacheln: Talked (Uhrzeit), Medication (Uhrzeit oder Open).
  3. "Idea for today's call", aus dem Familienprofil (nie aus Gesprächen).
  4. Kurze Zeitleiste "Today".
  5. Eine Zeile: "You never see what Mum talks about."
- Vorlage für alle Texte und das Aussehen: `material/app-screens/` (vier englische Screens vom 26.11.).
- Status alle 3 Sekunden neu laden. Vorbild: Apple „Wo ist?“ und die Zusammenfassung in Apple Health.

## Demo `/demo`
Links das Gerät mit Gespräch (breit), rechts ein Handy-Rahmen mit der App. Beides läuft gegen denselben Server.
Das Pitch-Deck läuft über `http://localhost:3344` (nicht als Datei), sonst blockiert der Browser das Mikrofon in der Demo. Es zeigt `/demo` als ganze Folie 5. Damit der Klicker dort weiterblättert, binden `/navia`, `/app` und `/demo` ein kleines Skript ein: Läuft die Seite in einem Rahmen, gehen Bild runter, Bild hoch und Pfeil rechts/links per `postMessage({ navia: 'weiter' | 'zurueck' })` an `window.top` (nicht in Eingabefeldern).

## Offline-Modell (Track Going Offline)
- Aufgabe und Daten: `material/job_description.json`, `material/train.csv` (180 Sätze: 120 deutsch, 60 englisch, 45 je Etikett), `material/test.csv` (84 Sätze: 60 deutsch, 24 englisch, nie im Training). In `eval/ergebnisse.md` Treffer auch getrennt nach Sprache ausweisen.
- Training bei distil labs (kleines Student-Modell), Export nach Ollama als `navia-sicherheit`.
- `eval/`: gleiche 60 Testsätze gegen Basismodell gleicher Größe, Navia-Modell, Gemini und Regeln. Ausgabe: Treffer, Antwortzeit, verpasste Notfälle, Fehlalarme als `eval/ergebnisse.md`.
- Vergleichswert von Donnerstag (nur Regeln): 56,7 % richtig, 11 von 15 Notfällen verpasst, 1 Fehlalarm.

## Marke
- Farben: Creme #F8F4EC, Papier #FFFDF8, Salbei #8D9E8C (dunkel #55664F), Rost #965923, Braun #432712, Alarm #C2452D.
- Logos: `material/marke/` (Wortmarke Salbei, Schmetterling, App-Icons). Icons im UI: Lucide.

## Startskript
`NAVIA STARTEN.bat` beendet alte Server auf 3333 und 3344 per PowerShell (`Get-NetTCPConnection`), nicht per `netstat | findstr LISTENING`: Auf deutschem Windows heißt der Zustand „ABHÖREN“, dann greift der Filter nicht und der neue Server startet nicht.
