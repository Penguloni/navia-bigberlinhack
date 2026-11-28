/* ============================================================
   NEU 26.11.2026
   MESSWERTE der Offline-Folie, gemessen am 28.11.2026 beim Hackathon
   (Skript eval/vergleich.js im Repo, Ergebnis eval/ergebnisse.md).
   Nie schätzen, nur echte Messwerte.
   ============================================================ */
window.MESSUNG = {
  "eval.base":  26,       // Grundmodell Qwen3-0.6B ohne Training: 25,69 % (distil labs, LLM-as-a-Judge, 28.11.2026)
  "eval.navia": 96,       // Navia-Modell lokal in Ollama: 138 von 144 richtig (eval/ergebnisse.md, 28.11.2026); distil labs: 95,83 %
  "eval.liste": 67,       // Stichwortliste: 96 von 144 richtig (eval/ergebnisse.md)
  "eval.ms":    129,      // ms pro Satz (Median), gemessen auf dem Pitch-Laptop am 28.11., 15:40 (Codespace nur CPU: 819)
  "eval.n":     144,      // Testsätze, deutsch und englisch, 36 Notfälle, keiner im Training
  "eval.mb":    "610 MB"  // GGUF-Datei (8 Bit) in Ollama
};

/* Beispielsätze für die Offline-Folie (v11: alles Englisch, zitat_de nur für die deutsche Fassung mit Taste L). */
window.OFFLINE_BSP = [
  { zitat: "“I fell, I can’t get up.”", zitat_de: "„Ich bin hingefallen, ich komm nicht mehr hoch.“", de: "Ingrid im Flur", en: "Ingrid in the hallway", etikett: "off.e1", klasse: "e-notfall" },
  { zitat: "“I’ve already taken it, love.”", zitat_de: "„Hab ich schon genommen, Kind.“", de: "nach der Erinnerung um 18 Uhr", en: "after the 6 pm reminder", etikett: "off.e2", klasse: "e-ok" },
  { zitat: "“Later, I don’t feel like it right now.”", zitat_de: "„Später, ich hab grad keine Lust.“", de: "Navia fragt in 30 Minuten noch einmal", en: "Navia asks again in 30 minutes", etikett: "off.e3", klasse: "e-spaeter" },
  { zitat: "“Paul scored a goal today!”", zitat_de: "„Der Paul hat heute ein Tor geschossen!“", de: "bleibt privat, keine Meldung", en: "stays private, no alert", etikett: "off.e4", klasse: "" }
];

/* Partner-Technologien für die Anhang-Folie. Logo: assets/partner/<id>.svg (oder .png), sonst wird der Name gezeigt. */
window.PARTNER = [
  { id: "gradium",  name: "Gradium",        de: ["Stimme", "Spracherkennung und Sprachausgabe in Echtzeit, Deutsch und Englisch, EU-Server."], en: ["Voice", "Real-time speech recognition and speech output in German and English, EU servers."], code: "lib/gradium.js" },
  { id: "gemini", zeichen: true,   name: "Gemini",         de: ["Gespräch", "Google DeepMind. Führt das Gespräch mit Ingrids Familienprofil als Anweisung."], en: ["Conversation", "Google DeepMind. Holds the conversation with Ingrid’s family profile as its instruction."], code: "lib/gemini.js" },
  { id: "distil",   name: "distil labs",    de: ["Offline-Sicherheit", "Kleines Modell, feinjustiert auf Notfall und Medikamente. Läuft lokal."], en: ["Offline safety", "Small model fine-tuned for emergencies and medication. Runs locally."], code: "distil/ · lib/absicht.js · eval/" },
  { id: "vonage", zeichen: true,   name: "Vonage",         de: ["Notruf und 2FA", "Voice API ruft Anna beim Sturz an. Verify API schützt die Familien-App."], en: ["Emergency call and 2FA", "Voice API calls Anna after a fall. Verify API protects the family app."], code: "lib/vonage.js" },
  { id: "clickhouse", zeichen: true, name: "ClickHouse",   de: ["Status-Zeitleiste", "Speichert nur Ereignisse wie „hat geredet“ oder „Tablette 18:03“, nie Inhalte."], en: ["Status timeline", "Stores only events like “talked” or “pill 6:03 pm”, never content."], code: "lib/clickhouse.js" },
  { id: "tavily", zeichen: true,   name: "Tavily",         de: ["Aktuelles", "Sucht Nachrichten und Wetter, damit Navia über heute reden kann."], en: ["Today’s news", "Finds news and weather so Navia can talk about today."], code: "lib/tavily.js" },
  { id: "aikido",   name: "Aikido",         de: ["Sicherheit", "Scannt Code und Abhängigkeiten. Bericht als Screenshot in der Abgabe."], en: ["Security", "Scans code and dependencies. Report screenshot in the submission."], code: "Scan-Bericht in der Abgabe" }
];
