# Navia: Strategie für den Endspurt (Stand 28.11.2026, abends)

> **Korrektur 29.11.2026, 12:05:** Das Handbuch techeurope.notion.site/bigberlinhack, auf dem dieser Text beruht, beschreibt die Ausgabe vom **April 2026**. Für dieses Wochenende gilt die Event-Seite auf hackathons.techeurope.io: Tracks Almedia, Arbio, Cortea, **distil labs "Going Offline"**, F13, Qontext, Reonic und Wildcard; Partner-Technik Aikido, ClickHouse, Gradium, Tavily, Vonage, Google DeepMind; Side Challenges Vonage (2FA), Gradium, Tavily, Aikido, ClickHouse, Gemini; mindestens 4 Partner-Technologien, im distil-labs-Track 1. Navia tritt deshalb im Track **Going Offline** an. Der Rest dieses Dokuments ist der Stand vom 28.11. abends.

Kurz und ehrlich: was die Regeln verlangen, welcher Track passt, wie das Produkt für Oma und Familie funktioniert, und was bis Sonntag 14:00 noch fehlt.

## 1. Wichtigster Fund: Den Track "Going Offline (distil labs)" gibt es in diesem Jahr nicht

Laut aktuellem Hackathon-Handbuch (techeurope.notion.site/bigberlinhack, abgerufen 28.11. abends) gibt es diese Tracks:

| Track | Passt zu Navia? |
|---|---|
| Buena (Kontext-Datei pro Immobilie) | nein |
| Qontext (Firmendaten als Kontext) | nein |
| Inca (Telefon-Agent, der als Mensch durchgeht) | nein |
| Hera (Video-Agenten) | nein |
| Peec AI (KI-Marketer) | nein |
| Reonic (Solar-Planung) | nein |
| **telli & ai-coustics: Voice AI that works in the wild** | **ja, sehr gut** |
| **Wildcard: build whatever you want** | ja |

distil labs, Vonage und ClickHouse sind dieses Jahr **keine** Partner. Partner sind: Google DeepMind (Gemini), Tavily, Lovable, Gradium, Aikido, Pioneer by Fastino.
Das Handbuch, aus dem "Going Offline" stammte, war sehr wahrscheinlich das der ersten Ausgabe (anderer Discord, kleinerer Preispool). Bitte vor Ort oder im Discord kurz bestätigen lassen.

### Empfehlung: Track "Voice AI that works in the wild" (telli × ai-coustics)

- **Warum:** Navia ist genau das: eine Sprach-KI im echten Wohnzimmer. Fernseher läuft, Küche klappert, ältere Stimme, Dialekt. Und wir haben schon eine Messung, die zur Bewertung passt.
- **Bewertung laut Handbuch:** "design your own audio intelligence metric" (zum Beispiel Wortfehler oder Aufgaben-Erfolg unter Lärm) und zeigen, dass der Agent sie besteht.
- **Unsere Messgröße:** *Notfall-Trefferquote, während der Fernseher läuft.* Der Prüfstand ist gebaut: `http://localhost:3333/pruefstand`. Er nimmt 16 Sätze in Navias Stimme, mischt Fernseh-Gerede in vier Lautstärken dazu und schickt alles durch die echte Kette (Gradium, Sicherheitsmodell). Ergebnis: Trefferquote, Fehlalarme, Wortfehlerrate.
- **Pflicht für den Track:** das ai-coustics SDK für die Audio-Schicht. Es gibt ein Node.js-Paket (`@ai-coustics/aic-sdk`) und eine Browser-Version (WASM). Braucht einen SDK-Lizenzschlüssel von developers.ai-coustics.com. **Dafür brauche ich Leans OK** (Paket installieren, Schlüssel holen). Einbau: Ton vom Mikrofon zuerst durch ai-coustics, dann zu Gradium. Danach zeigt der Prüfstand "ohne / mit ai-coustics".
- **Plan B: Wildcard.** Kein SDK nötig. Aber vermutlich der vollste Track, und pro Track kommt nur ein Team ins Finale.

### Side Challenges, die wir mitnehmen

- **Gradium, best use:** Wir nutzen Live-Erkennung mit Satzende-Erkennung, Stimme als Strom, Schlüsselwörter, US-Stimmen. In der Abgabe ausdrücklich angeben.
- **Aikido, most secure build:** Repo bei Aikido verbinden, Screenshot des Berichts. Unser Stresstest (`eval/stresstest.md`) passt dazu.
- **Pioneer (Fastino):** "Fine-tune a model that replaces a general-purpose LLM API call". Unser Sicherheitsmodell ist genau so ein Modell, aber mit distil labs trainiert. Mit Pioneer neu zu trainieren wäre ein eigener Abend; eher nicht.

## 2. Regeln (Abgabe bis Sonntag 14:00)

- Team höchstens 5 Personen. Mindestens **3 Partner-Technologien**: Gemini, Gradium, Tavily. Erfüllt.
- **2-Minuten-Video** (Loom o.ä.): Lösung erklären und die wichtigsten Funktionen live zeigen.
- **Öffentliches GitHub-Repo** mit README (Setup), Doku aller APIs und Werkzeuge, genug Technik-Doku für die Jury.
- Projekt muss **neu auf dem Hackathon** entstanden sein (Boilerplates erlaubt). **Risiko:** Ein Prototyp entstand am 26.11. Das steht ehrlich in `docs/planung/` und im README. Wenn die Jury fragt: Idee, Daten und ein erster Entwurf waren vorbereitet. Gebaut wurde am Hackathon der Gesprächsmodus, die Live-Erkennung, die Streaming-Stimme, die Sicherheitsprüfung, die Notfall-Kette und die Bühnen-Ansicht. Die Commits zeigen es.
- Bewertung Runde 1: Kreativität, technische Tiefe, Bonus für gute Nutzung der Partner. Danach 8 Finalisten (einer pro Track), 15:00 Bekanntgabe, 5 Minuten live.

## 3. Anruf: simulieren oder bezahlen?

- **Jetzt gebaut:** In der Demo klingelt Annas Handy in der Familien-App, mit Anruf-Bildschirm, Klingelton, Annehmen und Navias Ansage in ihrer Stimme. Ehrlich beschriftet: "Demo-Anruf, im Produkt ein echter Telefonanruf". Kostet nichts und ist auf der Bühne sichtbar.
- **Echter Anruf mit Vonage:** Das Testkonto (2 € Guthaben) kann laut Dashboard keine Nummer kaufen. Dafür muss es auf ein bezahltes Konto umgestellt werden.
- **Twilio** (Alternative): Mit einem Testkonto lassen sich verifizierte Nummern anrufen, vorher läuft aber ein Trial-Hinweis. Eigene Ansagen (TwiML) gibt es laut aktueller Doku erst nach dem Upgrade. Twilio ist außerdem kein Partner.
- **Empfehlung:** Demo-Anruf in der App plus SMS. Vonage ist dieses Jahr kein Partner und bringt deshalb keine Punkte. Den Vonage-Schlüssel trotzdem reparieren, damit SMS und der Login per SMS-Code funktionieren.

## 4. Das Produkt in einem Absatz

**Wer kauft:** die erwachsene Tochter oder der Sohn (40 bis 60), die sich um die Mutter sorgen, die allein lebt.
**Wer nutzt:** die Mutter oder der Vater (75+), ohne Smartphone-Kenntnisse.
**Was es tut:** Navia steht auf dem Tisch, redet mit ihr, erinnert an Tabletten, erkennt Notfälle (auch ohne Internet) und sagt der Familie nur, *dass* alles gut ist, nie *was* gesagt wurde.

### Was Oma feiern würde
- "Ich muss nichts bedienen": einmal antippen, reden, fertig. Keine App, kein Bildschirm.
- Jemand fragt nach ihrem Garten, ihren Enkeln, ihrer Zeit als Hostess 1972, und erinnert sich daran.
- Die Tabletten-Erinnerung kommt mit einem sanften Gong und klingt nicht wie ein Wecker.
- Sie fühlt sich nicht überwacht: Was sie sagt, bleibt bei ihr.
- Im Notfall reicht ein Satz: "Ich bin gefallen".

### Was die Tochter feiern würde
- Ein Blick aufs Handy: "Alles gut, heute geredet, Tablette genommen."
- Ruhe am Abend, ohne jeden Tag anrufen zu müssen.
- Im Notfall klingelt ihr Handy sofort, mit Ansage, was los ist.
- Gesprächsthemen vorschlagen ("Frag sie nach Pauls Fußballspiel").

### Onboarding aus Sicht der Tochter (10 Minuten, am eigenen Handy)
1. Gerät bestellen. Die Mutter muss es nur einstecken. WLAN richtet die Tochter vorher in der App ein, oder es läuft über die mitgelieferte SIM.
2. In der App: Name der Mutter, Anrede (du/Sie), Sprache, Stimme wählen und anhören.
3. Tabletten mit Uhrzeit eintragen (Foto vom Medikamentenplan wäre der nächste Schritt).
4. Notfallkontakte und Reihenfolge festlegen (Tochter, Sohn, Nachbarin).
5. Drei Dinge, über die die Mutter gern redet, und ein Thema, das tabu ist.
6. **Einwilligung der Mutter**, auf dem Gerät gesprochen: "Ja, Navia darf mich erinnern und im Notfall Anna anrufen." Das ist rechtlich nötig (Gesundheitsdaten) und für die Würde wichtig.
7. Erstes Gespräch: Navia stellt sich vor und sagt ehrlich, dass sie eine KI ist.

### Was große Anbieter machen (und was wir übernehmen)
- **ElliQ (Intuition Robotics, USA):** Der Großteil der Gespräche wird von der KI begonnen, nicht vom Menschen. Dazu Gesundheitsziele und ein "Check-Engine-Licht", das Familie und Ärzte bei Veränderungen warnt, ohne Diagnose. **Übernehmen:** proaktive Erinnerungen und Nachfragen (gebaut) und Wochen-Trends nur aus Labels (Roadmap). **Nicht übernehmen:** Kamera, Fragebögen zur Gesundheit.
- **Hume AI:** erkennt Gefühle an der Stimme. **Nicht jetzt:** Laut AI Act ist das "emotion recognition" und hochriskant. Navia erkennt Gefühle nur aus den Worten.

## 5. Regularien (Produkt, nicht Hackathon)

- **DSGVO:** Medikamente und Notfälle sind Gesundheitsdaten (Art. 9). Deshalb ausdrückliche Einwilligung der Mutter, Datensparsamkeit (nur Labels, keine Inhalte), Speicherort EU.
- **AI Act:** Navia muss klar sagen, dass sie eine KI ist (Transparenzpflicht). Keine Emotionserkennung aus der Stimme.
- **Medizinprodukt (MDR):** Solange Navia nichts diagnostiziert oder behandelt, ist sie kein Medizinprodukt. Darum "nie eine Diagnose", keine Dosis-Ratschläge.
- **Finanzierung:** Digitale Pflegeanwendung (DiPA): bis zu 40 € im Monat aus der Pflegeversicherung, aber nur nach Aufnahme ins BfArM-Verzeichnis (bisher leer).

## 6. Bis Sonntag 14:00 (Reihenfolge)

1. Track entscheiden (Lean). Bei "Voice AI in the wild": ai-coustics-Schlüssel holen, ich baue es ein und messe mit dem Prüfstand.
2. Prüfstand laufen lassen, Zahlen auf eine Folie.
3. Folien: Track klar auf Titel- und Technik-Folie. "Going Offline" und distil labs als Track-Bezug raus; das Offline-Modell bleibt als Stärke.
4. README anpassen (Track, Partner, Setup), Repo öffentlich (Leans OK; vorher Lizenzen prüfen: GGUF und Schriften nicht ins Repo).
5. Aikido verbinden, Screenshot.
6. 2-Minuten-Video aufnehmen.
7. Abgabeformular ausfüllen und Gradium (und Aikido) als genutzt angeben.
