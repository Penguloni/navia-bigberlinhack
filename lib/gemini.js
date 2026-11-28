// Gemini: schreibt Navias Antworten im Gespräch.
// Wenn Ingrid nach etwas Aktuellem fragt (Wetter, Nachrichten, Fußball),
// ruft Gemini selbst das Werkzeug "websuche" auf, und wir fragen Tavily.

const einstellungen = require('./einstellungen');
const { hole, fehlerText } = require('./netz');
const tavily = require('./tavily');

// Werkzeug, das Gemini benutzen darf
const WERKZEUGE = [{
  functionDeclarations: [{
    name: 'websuche',
    description: 'Sucht aktuelle Informationen im Internet, zum Beispiel Wetter, Nachrichten, Fußballergebnisse oder Öffnungszeiten.',
    parameters: {
      type: 'OBJECT',
      properties: { frage: { type: 'STRING', description: 'Die Suchanfrage auf Deutsch, mit Ort und Datum wenn wichtig' } },
      required: ['frage'],
    },
  }],
}];

// Navias Anweisung aus dem Profil bauen (wie auf der Pitch-Folie "Bei Ingrid heißt sie Lotte")
function systemAnweisung({ profil, status }) {
  const jetzt = new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const s = einstellungen;
  const medikament = status.medikament.zustand === 'genommen'
    ? `${s.seniorName} hat ihre ${profil.medikament} heute schon genommen.`
    : `${s.seniorName} hat ihre ${profil.medikament} (fällig um ${profil.medikamentUhrzeit} Uhr) heute noch nicht bestätigt.`;

  return [
    `Du heißt ${s.naviaName} und bist eine KI, ein freundlicher Sprachbegleiter für ${s.seniorName}, die allein lebt.`,
    `Anrede: ${profil.anrede}.`,
    'Sprich einfach, warm und ruhig. Antworte mit höchstens zwei oder drei kurzen Sätzen und stell oft eine freundliche Rückfrage.',
    'Deine Antwort wird vorgelesen: keine Listen, kein Markdown, keine Emojis, keine Abkürzungen.',
    'Gib keine medizinischen Ratschläge und keine Dosierungen. Bei Beschwerden empfiehl, den Arzt oder die Familie anzurufen.',
    'Wenn jemand fragt, sag ehrlich, dass du eine KI bist.',
    `Erinnerungen: ${profil.erinnerungen}.`,
    `Hobbys: ${profil.hobbys}.`,
    `Themen, über die sie gern spricht: ${profil.themen}.`,
    `Tabu: ${profil.tabu} Sprich das nie von dir aus an.`,
    status.anstoss ? `Gesprächsanstoß von der Familie, bring ihn natürlich ein, wenn es passt: ${status.anstoss.text}` : '',
    medikament,
    `Jetzt ist ${jetzt}. ${s.seniorName} wohnt in Berlin.`,
    'Wenn nach Aktuellem gefragt wird (Wetter, Nachrichten, Sport), benutze das Werkzeug websuche und fasse das Ergebnis in einfachen Worten zusammen.',
  ].filter(Boolean).join('\n');
}

async function rufeGemini(modell, anfrage) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modell}:generateContent`;
  return hole(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': einstellungen.geminiSchluessel },
    body: JSON.stringify(anfrage),
  }, 30);
}

// verlauf: [{ role: 'user'|'model', text }]
async function antworte({ verlauf, text, profil, status }) {
  if (!einstellungen.geminiSchluessel) throw new Error('Gemini ist nicht eingerichtet');

  const inhalte = verlauf.slice(-10).map((z) => ({ role: z.role, parts: [{ text: z.text }] }));
  inhalte.push({ role: 'user', parts: [{ text }] });

  const anfrage = {
    systemInstruction: { parts: [{ text: systemAnweisung({ profil, status }) }] },
    contents: inhalte,
    tools: WERKZEUGE,
    // Wenig Nachdenken = schnellere Antwort. Denk-Tokens zählen mit, daher großzügiges Limit.
    generationConfig: { temperature: 0.8, maxOutputTokens: 1500, thinkingConfig: { thinkingLevel: 'low' } },
  };

  // Falls ein Modellname nicht (mehr) existiert, die nächsten probieren
  const modelle = [...new Set([einstellungen.geminiModell, 'gemini-flash-latest', 'gemini-2.5-flash'])];
  let modell = modelle[0];
  const quellen = [];

  // Höchstens 3 Runden: Antwort oder Werkzeug-Aufruf
  for (let runde = 0; runde < 3; runde++) {
    let antwort = await rufeGemini(modell, anfrage);
    while (antwort.status === 404 && modelle.indexOf(modell) < modelle.length - 1) {
      modell = modelle[modelle.indexOf(modell) + 1];
      antwort = await rufeGemini(modell, anfrage);
    }
    // Ältere Modelle kennen thinkingLevel nicht: dann ohne diese Einstellung
    if (antwort.status === 400 && anfrage.generationConfig.thinkingConfig) {
      delete anfrage.generationConfig.thinkingConfig;
      antwort = await rufeGemini(modell, anfrage);
    }
    if (!antwort.ok) throw new Error('Gemini: ' + (await fehlerText(antwort)));

    const daten = await antwort.json();
    const inhalt = daten.candidates && daten.candidates[0] && daten.candidates[0].content;
    const teile = (inhalt && inhalt.parts) || [];
    const aufruf = teile.find((t) => t.functionCall);

    if (!aufruf) {
      const textTeile = teile.filter((t) => t.text && !t.thought).map((t) => t.text);
      return { text: textTeile.join(' ').trim() || 'Entschuldige, das habe ich nicht verstanden. Sagst du es nochmal?', modell, quellen };
    }

    // Gemini möchte im Netz suchen: Tavily fragen und das Ergebnis zurückgeben
    const frage = (aufruf.functionCall.args && aufruf.functionCall.args.frage) || text;
    let ergebnis;
    try {
      ergebnis = await tavily.websuche(frage);
      quellen.push(...ergebnis.quellen.map((q) => q.url));
    } catch (fehler) {
      ergebnis = { fehler: 'Websuche gerade nicht möglich' };
    }
    // Die Antwort des Modells unverändert anhängen (wichtig bei Gemini 3: "thought signatures")
    anfrage.contents.push(inhalt);
    anfrage.contents.push({
      role: 'user',
      parts: [{ functionResponse: { name: 'websuche', response: { ergebnis } } }],
    });
  }
  return { text: 'Da muss ich passen. Erzähl mir lieber, wie es dir geht.', modell, quellen };
}

module.exports = { antworte, systemAnweisung };
