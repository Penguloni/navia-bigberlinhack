// Gradium: Sprache zu Text (hören) und Text zu Sprache (sprechen).

const einstellungen = require('./einstellungen');
const { hole, fehlerText } = require('./netz');

let gewaehlteStimme = einstellungen.gradiumStimme || null;

function kopf(extra = {}) {
  return { 'x-api-key': einstellungen.gradiumSchluessel, ...extra };
}

// Eine deutsche Stimme aus dem Gradium-Katalog wählen (einmal, dann merken)
async function stimmeWaehlen() {
  if (gewaehlteStimme) return gewaehlteStimme;

  const versuche = [
    '?include_catalog=true&locale=de-de&gender=female&limit=20',
    '?include_catalog=true&locale=de-de&limit=20',
    '?include_catalog=true&limit=100',
  ];
  for (const filter of versuche) {
    const antwort = await hole(einstellungen.gradiumUrl + '/voices/' + filter, { headers: kopf() }, 10);
    if (!antwort.ok) continue;
    const stimmen = await antwort.json();
    // Beim letzten Versuch selbst nach Deutsch filtern
    const deutsch = stimmen.filter((s) => String(s.language || '').toLowerCase().startsWith('de'));
    const auswahl = deutsch[0] || (filter.includes('locale') ? stimmen[0] : null);
    if (auswahl) {
      gewaehlteStimme = auswahl.uid;
      console.log(`Gradium-Stimme: ${auswahl.name} (${auswahl.uid})`);
      return gewaehlteStimme;
    }
  }
  throw new Error('Keine deutsche Gradium-Stimme gefunden. Bitte GRADIUM_STIMME in .env setzen.');
}

// Text -> WAV-Audio (Buffer)
async function sprechen(text) {
  if (!einstellungen.gradiumSchluessel) throw new Error('Gradium ist nicht eingerichtet');
  const stimme = await stimmeWaehlen();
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
async function hoeren(wavPuffer) {
  if (!einstellungen.gradiumSchluessel) throw new Error('Gradium ist nicht eingerichtet');
  const config = encodeURIComponent(JSON.stringify({ language: 'de' }));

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

module.exports = { sprechen, hoeren, stimmeWaehlen };
