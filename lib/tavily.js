// Tavily: holt aktuelle Infos aus dem Netz (Wetter, Nachrichten, Fußball).
// Gemini ruft das als Werkzeug "websuche" auf, wenn Ingrid nach etwas Aktuellem fragt.

const einstellungen = require('./einstellungen');
const { hole, fehlerText } = require('./netz');

async function websuche(frage) {
  if (!einstellungen.tavilySchluessel) throw new Error('Tavily ist nicht eingerichtet');
  // Wetter nie über die Nachrichtensuche (dort kommen Artikel statt Messwerten, dann rät Gemini)
  const istWetter = /weather|wetter|temperat|degrees|grad\b|forecast|vorhersage|rain|regen|snow|schnee/i.test(frage);
  const nachrichten = !istWetter && /news|headline|newspaper|nachricht|zeitung|schlagzeile|neues|today|heute/i.test(frage);

  const antwort = await hole('https://api.tavily.com/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + einstellungen.tavilySchluessel,
    },
    body: JSON.stringify({
      query: frage,
      search_depth: 'basic',
      topic: nachrichten ? 'news' : 'general',
      // Nachrichten: nur von heute, dafür ein paar Schlagzeilen mehr (für "Was steht in der Zeitung?")
      ...(nachrichten ? { time_range: 'day' } : {}),
      max_results: nachrichten ? 5 : 3,
      // Keine fertige Tavily-Antwort anfordern: das kostet Sekunden, Gemini fasst sowieso selbst zusammen
    }),
  }, 8);
  if (!antwort.ok) throw new Error('Tavily: ' + (await fehlerText(antwort)));

  const daten = await antwort.json();
  // Kurz halten: Gemini braucht nur das Wichtigste
  return {
    antwort: daten.answer || '',
    quellen: (daten.results || []).map((r) => ({
      titel: r.title,
      inhalt: String(r.content || '').slice(0, nachrichten ? 280 : 400),
      url: r.url,
    })),
  };
}

// ---------- Schlagzeilen des Tages ----------
// Ein Abruf, dann 15 Minuten im Speicher. Fragt Ingrid "Was gibt es Neues?", stehen die
// Nachrichten schon bereit: Gemini antwortet in einer Runde, ohne erst zu suchen (schneller).
// Nur seriöse Nachrichtenseiten, damit es echte Schlagzeilen sind und keine Randmeldungen.
const NACHRICHTEN_SEITEN = {
  de: ['tagesschau.de', 'zdf.de', 'spiegel.de', 'zeit.de', 'sueddeutsche.de', 'faz.net', 'br.de', 'dw.com'],
  en: ['dw.com', 'reuters.com', 'apnews.com', 'bbc.com', 'bbc.co.uk', 'theguardian.com', 'npr.org', 'euronews.com'],
};
const NACHRICHTEN_FRAGE = {
  de: 'wichtigste Nachrichten heute Deutschland und Welt',
  en: 'top news today Germany and the world',
};
const SPEICHERZEIT = 15 * 60 * 1000;
const schlagzeilenSpeicher = {}; // sprache -> { zeit, liste }
const schlagzeilenLaeuft = {}; // sprache -> laufender Abruf (damit nicht doppelt gefragt wird)

async function holeSchlagzeilen(l) {
  const antwort = await hole('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + einstellungen.tavilySchluessel },
    body: JSON.stringify({
      query: NACHRICHTEN_FRAGE[l],
      search_depth: 'basic',
      topic: 'news',
      time_range: 'day',
      max_results: 8,
      include_domains: NACHRICHTEN_SEITEN[l],
    }),
  }, 8);
  if (!antwort.ok) throw new Error('Tavily: ' + (await fehlerText(antwort)));
  const daten = await antwort.json();
  return (daten.results || []).map((r) => ({
    titel: String(r.title || '').trim(),
    inhalt: String(r.content || '').replace(/\s+/g, ' ').slice(0, 220),
    seite: String(r.url || '').replace(/^https?:\/\/(www\.)?/, '').split('/')[0],
  })).filter((r) => r.titel);
}

async function schlagzeilen(sprache = 'en') {
  if (!einstellungen.tavilySchluessel) return null;
  const l = sprache === 'de' ? 'de' : 'en';
  const s = schlagzeilenSpeicher[l];
  if (s && Date.now() - s.zeit < SPEICHERZEIT) return s;
  if (!schlagzeilenLaeuft[l]) {
    schlagzeilenLaeuft[l] = holeSchlagzeilen(l)
      .then((liste) => {
        if (liste.length) schlagzeilenSpeicher[l] = { zeit: Date.now(), liste };
        return schlagzeilenSpeicher[l] || null;
      })
      .finally(() => { schlagzeilenLaeuft[l] = null; });
  }
  try { return await schlagzeilenLaeuft[l]; } catch (fehler) {
    console.log('Tavily Schlagzeilen:', fehler.message);
    return s || null; // lieber etwas ältere Nachrichten als gar keine
  }
}

module.exports = { websuche, schlagzeilen };
