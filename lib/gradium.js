// Gradium: Sprache zu Text (hören) und Text zu Sprache (sprechen).

const einstellungen = require('./einstellungen');
const { hole, fehlerText } = require('./netz');

function kopf(extra = {}) {
  return { 'x-api-key': einstellungen.gradiumSchluessel, ...extra };
}

// Drei Stimmen je Sprache aus dem Gradium-Katalog (die Familie wählt in der App):
//   warm = warm und ruhig, froh = fröhlich, tief = tief und gelassen
const STIMMEN = {
  de: { warm: einstellungen.gradiumStimmeDe /* Nele */, froh: 'yHyu3PRfSmmiL2a4' /* Marlene */, tief: 'zyla-_bhVQtNTBdT' /* David */ },
  en: { warm: einstellungen.gradiumStimmeEn /* Everly */, froh: 'vimnD4UQG_36P43U' /* Aoife */, tief: 'kKmgHa8qUNt70kTT' /* Rupert */ },
};

function stimmeFuer(sprache, stil = 'warm') {
  const liste = STIMMEN[sprache === 'de' ? 'de' : 'en'];
  return liste[stil] || liste.warm;
}

// Text -> WAV-Audio (Buffer)
async function sprechen(text, sprache = 'en', stil = 'warm') {
  if (!einstellungen.gradiumSchluessel) throw new Error('Gradium ist nicht eingerichtet');
  const stimme = stimmeFuer(sprache, stil);
  const body = JSON.stringify({ text, voice_id: stimme, output_format: 'wav', only_audio: true });

  // Laut Doku heißt der Pfad /speech/tts, in manchen Beispielen /post/speech/tts
  for (const pfad of ['/speech/tts', '/post/speech/tts']) {
    const antwort = await hole(einstellungen.gradiumUrl + pfad, {
      method: 'POST',
      headers: kopf({ 'Content-Type': 'application/json' }),
      body,
    }, 30);
    if (antwort.status === 404 || antwort.status === 405) continue;
    if (!antwort.ok) throw new Error('Gradium TTS: ' + (await fehlerText(antwort)));
    return Buffer.from(await antwort.arrayBuffer());
  }
  throw new Error('Gradium TTS: Pfad nicht gefunden');
}

// WAV-Audio -> Text
// sprache: 'de', 'en' oder 'any' (Gradium erkennt die Sprache selbst)
async function hoeren(wavPuffer, sprache = 'any') {
  if (!einstellungen.gradiumSchluessel) throw new Error('Gradium ist nicht eingerichtet');
  const config = encodeURIComponent(JSON.stringify({ language: sprache }));

  for (const pfad of ['/speech/asr', '/post/speech/asr']) {
    const antwort = await hole(`${einstellungen.gradiumUrl}${pfad}?json_config=${config}`, {
      method: 'POST',
      headers: kopf({ 'Content-Type': 'audio/wav' }),
      body: wavPuffer,
    }, 30);
    if (antwort.status === 404 || antwort.status === 405) continue;
    if (!antwort.ok) throw new Error('Gradium STT: ' + (await fehlerText(antwort)));

    // Antwort ist NDJSON: eine JSON-Nachricht pro Zeile
    const zeilen = (await antwort.text()).split('\n').filter(Boolean);
    const teile = [];
    for (const zeile of zeilen) {
      try {
        const nachricht = JSON.parse(zeile);
        if (nachricht.type === 'text' && nachricht.text) teile.push(nachricht.text);
        if (nachricht.type === 'error') throw new Error('Gradium STT: ' + nachricht.message);
      } catch (fehler) {
        if (String(fehler.message).startsWith('Gradium')) throw fehler;
      }
    }
    return teile.join(' ').replace(/\s+/g, ' ').trim();
  }
  throw new Error('Gradium STT: Pfad nicht gefunden');
}

module.exports = { sprechen, hoeren, stimmeFuer };
