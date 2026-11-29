// Einstellungen: liest die Datei .env und sammelt alle Werte an einer Stelle.
// Wir nutzen bewusst kein Zusatzpaket (wie dotenv), damit "node server.js" ohne Installation läuft.

const fs = require('fs');
const path = require('path');

const WURZEL = path.join(__dirname, '..');

// Schritt 1: Schlüsseldatei Zeile für Zeile lesen ("NAME=wert")
// Erlaubt sind .env oder schluessel.txt (beide stehen in .gitignore)
function ladeEnvDatei() {
  // Für Film-Aufnahmen und Tests: ohne Schlüsseldatei starten, dann laufen keine echten Dienste
  if (process.env.OHNE_SCHLUESSEL === 'ja') return;
  const datei = ['.env', 'schluessel.txt'].map((n) => path.join(WURZEL, n)).find((d) => fs.existsSync(d));
  if (!datei) return false;

  const zeilen = fs.readFileSync(datei, 'utf8').split(/\r?\n/);
  const ausDatei = new Set(); // Namen, die wir selbst aus der Datei gesetzt haben
  for (const zeile of zeilen) {
    const sauber = zeile.trim();
    if (!sauber || sauber.startsWith('#')) continue; // leere Zeilen und Kommentare überspringen

    const gleich = sauber.indexOf('=');
    if (gleich === -1) continue;

    const name = sauber.slice(0, gleich).trim();
    let wert = sauber.slice(gleich + 1).trim();
    // Anführungszeichen außen entfernen: NAME="wert" -> wert
    if ((wert.startsWith('"') && wert.endsWith('"')) || (wert.startsWith("'") && wert.endsWith("'"))) {
      wert = wert.slice(1, -1);
    }
    // Werte aus der echten Umgebung haben Vorrang.
    // Steht ein Name doppelt in der Datei, gilt die spätere Zeile, wenn sie nicht leer ist
    // (z.B. unten nachgetragenes LOKAL_OHNE_LOGIN=ja gegen das alte =nein weiter oben).
    if (process.env[name] === undefined || (ausDatei.has(name) && wert !== '')) {
      process.env[name] = wert;
      ausDatei.add(name);
    }
  }
  return true;
}

const envGefunden = ladeEnvDatei();
const e = (name, standard = '') => (process.env[name] || standard).trim();

// Schritt 2: alle Einstellungen mit sinnvollen Standardwerten
const einstellungen = {
  envGefunden,
  wurzel: WURZEL,

  // Server: standardmäßig nur auf diesem Rechner erreichbar (sicherer)
  host: e('HOST', '127.0.0.1'),
  port: Number(e('PORT', '3333')),
  // Pitch-Deck läuft auf einem anderen Port und darf die Demo einbetten
  deckHerkunft: e('DECK_HERKUNFT', 'http://localhost:3344 http://127.0.0.1:3344'),
  // Sprache der Oberfläche und der festen Sätze, bis Ingrid etwas sagt (en oder de)
  sprache: e('SPRACHE', 'en'),

  // Die Menschen im Demo-Szenario (aus dem Pitch)
  seniorName: e('SENIOR_NAME', 'Ingrid'),
  naviaName: e('NAVIA_NAME', 'Navia'),
  familieName: e('FAMILIE_NAME', 'Anna'),
  familieRolle: e('FAMILIE_ROLLE', 'daughter'), // wer die Familie ist, auf Englisch für Gemini (daughter, grandson, son ...)

  // Test mit einer echten älteren Person über einen geheimen Link (siehe "NAVIA OMA-TEST STARTEN.bat")
  omaTest: /^(ja|yes|1|true)$/i.test(e('OMA_TEST', 'nein')),
  gastAnrede: e('GAST_ANREDE', 'duzen'), // duzen (passt zu den festen Sätzen) oder siezen
  gastWohnort: e('GAST_WOHNORT', ''),
  datenOrdner: (e('DATEN_ORDNER', 'daten').match(/^[a-z0-9_-]{1,30}$/i) || ['daten'])[0],
  familieTelefon: e('ANNA_TELEFON', e('FAMILIE_TELEFON')), // z.B. 4917612345678 (ohne +)
  seniorTelefon: e('INGRID_TELEFON'), // für den Knopf "Call Mum" in der App (optional)

  // Google Gemini (Gespräch)
  geminiSchluessel: e('GEMINI_API_KEY'),
  geminiModell: e('GEMINI_MODELL', 'gemini-3.5-flash'),
  // Schnelles Modell für kurze Gesprächssätze, wird zuerst gefragt (leer = nur GEMINI_MODELL)
  geminiSchnell: e('GEMINI_SCHNELL', 'gemini-3.5-flash-lite'),
  // Klügeres Modell nur für echte Wissensfragen (leer = immer das schnelle)
  geminiKlug: e('GEMINI_KLUG', 'gemini-3.5-flash'),

  // Gradium (Sprache zu Text und Text zu Sprache)
  gradiumSchluessel: e('GRADIUM_API_KEY'),
  gradiumUrl: e('GRADIUM_URL', 'https://api.gradium.ai/api'),
  gradiumStimmeDe: e('GRADIUM_STIMME_DE', '2A2fFf8SkDEJ8nzx'), // Nele: warme deutsche Stimme
  gradiumStimmeEn: e('GRADIUM_STIMME_EN', 'vjFyp2BcCyTlUmYb'), // Everly: ruhige englische Stimme
  // Sprechtempo der Stimme: 0 = Standard, negativ = schneller, positiv = langsamer (Gradium erlaubt -4 bis 4)
  gradiumTempo: Math.max(-4, Math.min(4, Number(e('GRADIUM_TEMPO', '-2')) || 0)),
  // Gradium-Sprachmodell für die Stimme ('default' oder z.B. die aktuelle Beta)
  gradiumTtsModell: e('GRADIUM_TTS_MODELL', 'default'),
  // Wie sicher muss Gradium sein, dass Ingrid fertig ist? 0,5 = schneller, 0,7 = geduldiger
  satzendeSchwelle: Number(e('SATZENDE_SCHWELLE', '0.6')) || 0.6,

  // ai-coustics (säubert den Ton vom Mikrofon gegen Fernseher und Lärm)
  aicSchluessel: e('AIC_SDK_LICENSE'),
  aicModell: e('AIC_MODELL', 'quail-vf-2.3-s-16khz'),
  aicStaerke: Math.max(0, Math.min(1, Number(e('AIC_STAERKE', '0.8')) || 0.8)),

  // Tavily (aktuelle Infos aus dem Netz)
  tavilySchluessel: e('TAVILY_API_KEY'),

  // Vonage (SMS im Notfall und SMS-Code beim Login)
  vonageSchluessel: e('VONAGE_API_KEY'),
  vonageGeheimnis: e('VONAGE_API_SECRET'),
  vonageAbsender: e('VONAGE_ABSENDER', 'Navia'),
  // Für den Notruf-Anruf (Vonage Voice): Application, privater Schlüssel als Datei, eigene Vonage-Nummer
  vonageApplication: e('VONAGE_APPLICATION_ID'),
  vonageSchluesselDatei: e('VONAGE_PRIVATE_KEY_DATEI', 'private.key'),
  vonageNummer: e('VONAGE_NUMMER'),
  // Ohne echte Telefonnummer: Annas App klingelt stattdessen (für die Demo). DEMO_ANRUF=nein schaltet das ab.
  demoAnruf: !['nein', 'no', 'false', '0', 'aus'].includes(e('DEMO_ANRUF', 'ja').toLowerCase()),
  // Zweite Sicherung: vor dem Alarm fragt Navia einmal nach (RUECKFRAGE=nein schaltet das ab)
  rueckfrage: !['nein', 'no', 'false', '0', 'aus'].includes(e('RUECKFRAGE', 'ja').toLowerCase()),
  // Spracherkennung des Browsers über dessen Online-Dienst (nicht auf dem Gerät), wenn Gradium ausfällt.
  // Für die Vorführung an (simuliertes Offline), im Produkt mit BROWSER_CLOUD=nein ausschalten.
  browserCloud: !['nein', 'no', 'false', '0', 'aus'].includes(e('BROWSER_CLOUD', 'ja').toLowerCase()),

  // ClickHouse (Status-Zeitleiste), optional
  clickhouseUrl: e('CLICKHOUSE_URL'),
  clickhouseBenutzer: e('CLICKHOUSE_USER', 'default'),
  clickhousePasswort: e('CLICKHOUSE_PASSWORD'),

  // Lokales Modell über Ollama (von distil labs trainiert)
  ollamaUrl: e('OLLAMA_URL', 'http://127.0.0.1:11434'),
  // Alte Vorlagen hießen noch "navia-absicht": diesen Namen auf das echte Modell umbiegen
  ollamaModell: e('OLLAMA_MODELL', 'navia-sicherheit') === 'navia-absicht' ? 'navia-sicherheit' : e('OLLAMA_MODELL', 'navia-sicherheit'),

  // Pitch-Laptop: Familien-App öffnet auf diesem Rechner ohne SMS ("ja" / "nein")
  lokalOhneLogin: ['ja', 'yes', 'true', '1', 'an'].includes(e('LOKAL_OHNE_LOGIN', 'nein').toLowerCase().replace(/["'„“]/g, '').trim()),
};

// Kurzer Überblick, welche Dienste eingerichtet sind (ohne Schlüssel zu verraten)
einstellungen.dienste = () => ({
  gemini: Boolean(einstellungen.geminiSchluessel),
  gradium: Boolean(einstellungen.gradiumSchluessel),
  tavily: Boolean(einstellungen.tavilySchluessel),
  vonage: Boolean(einstellungen.vonageSchluessel && einstellungen.vonageGeheimnis),
  vonageAnruf: Boolean(einstellungen.vonageApplication && einstellungen.vonageNummer),
  clickhouse: Boolean(einstellungen.clickhouseUrl),
  familieTelefon: Boolean(einstellungen.familieTelefon),
});

module.exports = einstellungen;
