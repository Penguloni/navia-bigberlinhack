// Tavily: holt aktuelle Infos aus dem Netz (Wetter, Nachrichten, Fußball).
// Gemini ruft das als Werkzeug "websuche" auf, wenn Ingrid nach etwas Aktuellem fragt.

const einstellungen = require('./einstellungen');
const { hole, fehlerText } = require('./netz');

async function websuche(frage) {
  if (!einstellungen.tavilySchluessel) throw new Error('Tavily ist nicht eingerichtet');

  const antwort = await hole('https://api.tavily.com/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + einstellungen.tavilySchluessel,
    },
    body: JSON.stringify({
      query: frage,
      search_depth: 'basic',
      topic: /news|nachricht|neues|today|heute|berlin/i.test(frage) ? 'news' : 'general',
      max_results: 3,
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
      inhalt: String(r.content || '').slice(0, 400),
      url: r.url,
    })),
  };
}

module.exports = { websuche };
