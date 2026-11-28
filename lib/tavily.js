// Tavily: holt aktuelle Infos aus dem Netz (Wetter, Nachrichten, Fußball).
// Gemini ruft das als Werkzeug "websuche" auf, wenn Ingrid nach etwas Aktuellem fragt.

const einstellungen = require('./einstellungen');
const { hole, fehlerText } = require('./netz');

async function websuche(frage) {
  if (!einstellungen.tavilySchluessel) throw new Error('Tavily ist nicht eingerichtet');
  const nachrichten = /news|headline|newspaper|nachricht|zeitung|schlagzeile|neues|today|heute/i.test(frage);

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

module.exports = { websuche };
