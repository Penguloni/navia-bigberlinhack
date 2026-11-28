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
    description: 'Searches the web for current information, for example weather, news, football results or opening hours.',
    parameters: {
      type: 'OBJECT',
      properties: { frage: { type: 'STRING', description: 'The search query, with place and date if relevant' } },
      required: ['frage'],
    },
  }],
}];

// Navias Anweisung aus dem Familienprofil bauen. Auf Englisch, weil Navia beide Sprachen spricht.
function systemAnweisung({ profil, status, sprache }) {
  const jetzt = new Date().toLocaleString('en-GB', { timeZone: 'Europe/Berlin', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const s = einstellungen;
  const medikament = status.medikament.zustand === 'genommen'
    ? `${s.seniorName} has already taken her ${profil.medikamentEn} (${profil.medikament}) today.`
    : `${s.seniorName} has not yet confirmed her ${profil.medikamentEn} (${profil.medikament}, due at ${profil.medikamentUhrzeit}) today.`;

  return [
    `You are ${s.naviaName}, an AI voice companion for ${s.seniorName}, ${profil.alter ? profil.alter + ' years old, ' : ''}who lives alone in ${profil.wohnort}. Her daughter ${s.familieName} lives in ${profil.familieWohnort}.`,
    `Always answer in ${sprache === 'de' ? 'German' : 'English'}, the language she just used. ${profil.anrede === 'duzen' ? 'In German use the informal "du".' : 'In German use "Sie".'}`,
    'Speak simply, warmly and calmly. At most two or three short sentences, and often ask a kind follow-up question.',
    'Your answer is read aloud: no lists, no markdown, no emojis, no abbreviations.',
    'Give no medical advice and no doses. If she feels unwell, suggest calling her doctor or her daughter.',
    'If asked, say honestly that you are an AI.',
    `Memories: ${profil.erinnerungen}.`,
    `Hobbies: ${profil.hobbys}.`,
    `Topics she likes: ${profil.themen}.`,
    `Never bring this up yourself; if she starts talking about it, just listen gently: ${profil.tabu}.`,
    status.anstoss && !status.anstoss.benutzt ? `Her family suggests this topic, bring it in naturally when it fits: ${status.anstoss.text}` : '',
    medikament,
    `It is now ${jetzt}.`,
    'For anything current (weather, news, sport, events) use the tool websuche and summarise the result in simple words.',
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
async function antworte({ verlauf, text, profil, status, sprache = 'en' }) {
  if (!einstellungen.geminiSchluessel) throw new Error('Gemini ist nicht eingerichtet');

  const inhalte = verlauf.slice(-10).map((z) => ({ role: z.role, parts: [{ text: z.text }] }));
  inhalte.push({ role: 'user', parts: [{ text }] });

  const anfrage = {
    systemInstruction: { parts: [{ text: systemAnweisung({ profil, status, sprache }) }] },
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
      return { text: textTeile.join(' ').trim(), modell, quellen };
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
  return { text: '', modell, quellen };
}

module.exports = { antworte, systemAnweisung };
