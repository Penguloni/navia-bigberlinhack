// Einstellungen: liest die Datei .env und sammelt alle Werte an einer Stelle.
// Wir nutzen bewusst kein Zusatzpaket (wie dotenv), damit "node server.js" ohne Installation läuft.

const fs = require('fs');
const path = require('path');

const WURZEL = path.join(__dirname, '..');

// Schritt 1: Schlüsseldatei Zeile für Zeile lesen ("NAME=wert")
// Erlaubt sind .env oder schluessel.txt (beide stehen in .gitignore)
function ladeEnvDatei() {
  const datei = ['.env', 'schluessel.txt'].map((n) => path.join(WURZEL, n)).find((d) => fs.existsSync(d));
  if (!datei) return false;

  const zeilen = fs.readFileSync(datei, 'utf8').split(/\r?\n/);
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
    // Werte aus der echten Umgebung haben Vorrang
    if (process.env[name] === undefined) process.env[name] = wert;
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
  port: Number(e('PORT', '3000')),

  // Die Menschen im Demo-Szenario (aus dem Pitch)
  seniorName: e('SENIOR_NAME', 'Ingrid'),
  naviaName: e('NAVIA_NAME', 'Lotte'),
  familieName: e('FAMILIE_NAME', 'Anna'),
  familieTelefon: e('FAMILIE_TELEFON'), // z.B. 4917612345678 (ohne +)

  // Google Gemini (Gespräch)
  geminiSchluessel: e('GEMINI_API_KEY'),
  geminiModell: e('GEMINI_MODELL', 'gemini-3.5-flash'),

  // Gradium (Sprache zu Text und Text zu Sprache)
  gradiumSchluessel: e('GRADIUM_API_KEY'),
  gradiumUrl: e('GRADIUM_URL', 'https://api.gradium.ai/api'),
  gradiumStimme: e('GRADIUM_STIMME', '2A2fFf8SkDEJ8nzx'), // Nele: warme deutsche Stimme, auch on-device verfügbar

  // Tavily (aktuelle Infos aus dem Netz)
  tavilySchluessel: e('TAVILY_API_KEY'),

  // Vonage (SMS im Notfall und SMS-Code beim Login)
  vonageSchluessel: e('VONAGE_API_KEY'),
  vonageGeheimnis: e('VONAGE_API_SECRET'),
  vonageAbsender: e('VONAGE_ABSENDER', 'Navia'),

  // Lokales Modell über Ollama (von distil labs trainiert)
  ollamaUrl: e('OLLAMA_URL', 'http://127.0.0.1:11434'),
  ollamaModell: e('OLLAMA_MODELL', 'navia-absicht'),

  // Nur für Proben ohne Vonage: Login ohne SMS erlauben ("ja" / "nein")
  demoLoginErlaubt: e('ERLAUBE_DEMO_LOGIN', 'nein').toLowerCase() === 'ja',
};

// Kurzer Überblick, welche Dienste eingerichtet sind (ohne Schlüssel zu verraten)
einstellungen.dienste = () => ({
  gemini: Boolean(einstellungen.geminiSchluessel),
  gradium: Boolean(einstellungen.gradiumSchluessel),
  tavily: Boolean(einstellungen.tavilySchluessel),
  vonage: Boolean(einstellungen.vonageSchluessel && einstellungen.vonageGeheimnis),
  familieTelefon: Boolean(einstellungen.familieTelefon),
});

module.exports = einstellungen;
