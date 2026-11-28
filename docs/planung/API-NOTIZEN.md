# API-Notizen für Samstag (Recherche 26.11.2026, 18:30)

Kurz und nachgeprüft, damit am Samstag niemand Doku suchen muss. Vor dem Einbau trotzdem einmal gegen die aktuelle Doku halten.

## Gradium (Stimme)
- Auth: Header `x-api-key` bei allen Endpunkten.
- TTS in einem Rutsch: `POST https://api.gradium.ai/api/post/speech/tts` mit JSON `{ text, voice_id, output_format: "wav", only_audio: true }`, Antwort sind die Audio-Bytes. EU-Basis: `https://eu.api.gradium.ai/api`.
- Streaming: `wss://api.gradium.ai/api/speech/tts` (Text rein, Audio raus) und `wss://api.gradium.ai/api/speech/asr` (Audio rein, Text raus). Für die Demo reicht POST.
- STT per POST gibt es auch (Endpunkt „STT POST“ in der Doku). Genaue Parameter am Samstag in `docs.gradium.ai/llms.txt` nachsehen.
- Kostenloser Plan: 45.000 Credits im Monat, keine Kreditkarte. Schlüssel kann Lean also schon vor Samstag holen.
- Quellen: docs.gradium.ai (Migration, WebSocket-Lifecycle, API-Einführung), gradium.ai Blog.

## distil labs (Track Going Offline)
- Ablauf laut CLI-Doku: Modell anlegen, Daten vorbereiten, hochladen, Lehrer-Bewertung, Training, Download, Deploy.
- Befehle: `distil login`, `distil model create <name>`, `distil model upload-data <id> --data <ordner>` (Ordner mit `job_description.json`, `config.yaml`, `train.csv`, `test.csv`), Lehrer-Bewertung, `distil model run-training <id>`, Status mit `distil model training <id>`, dann `distil model download <id>`, lokal mit `ollama create <name> -f Modelfile`.
- Aufgabentyp für uns: `classification` (genau ein Etikett aus festen Klassen). Student zum Beispiel `Llama-3.2-1B-Instruct`.
- Windows: nur über WSL. Installation: `curl -fsSL https://cli-assets.distillabs.ai/install.sh | sh` in WSL.
- Training kann Stunden dauern. Deshalb gleich nach dem Start am Samstag hochladen und loslaufen lassen, nicht erst nachmittags.
- Es gibt ein offizielles Claude-Code-Plugin (`distil-cli-skill`), das die Befehle kennt: `/plugin marketplace add https://github.com/distil-labs/distil-cli-skill`, dann `/plugin install distil-cli@distil-cli-skill`.
- Quellen: distil-labs/distil-cli-skill (GitHub, DeepWiki-Zusammenfassung), claudepluginhub.com.

## Hackathon-Plattform (gelesen 26.11.2026, 18:25)
- Zugangscodes, Credits und Setup-Details der Partner gibt es erst nach dem Check-in vor Ort. Schlüssel, die nur über den Hackathon kommen, also erst Samstag früh.
- Ablauf Samstag: 10:00 Einlass, 10:45 Opening und Matchmaking, 13:00 Lunch, 19:00 Pizza. Sonntag: 14:00 Abgabe und Opt-in, 15:30 Live-Demos, 16:30 Preisverleihung.
- Ansprechpartner vor Ort: ClickHouse (Daniel Phiri, Grigorii Pervakov), Aikido (Martin Wieland); Fragen sonst in den Discord-Kanälen #distil-labs, #gradium, #tavily, #vonage, #google-deepmind, #clickhouse, #aikido.
- Team „Navia“ zeigt 1 von 5 Mitgliedern: **Elina muss noch dem Team beitreten.**
