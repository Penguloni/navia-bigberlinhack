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
// tempoVersatz: kleine Anpassung, wenn Ingrid um langsameres oder schnelleres Sprechen bittet (begrenzt)
async function sprechen(text, sprache = 'en', stil = 'warm', tempoVersatz = 0) {
  if (!einstellungen.gradiumSchluessel) throw new Error('Gradium ist nicht eingerichtet');
  const stimme = stimmeFuer(sprache, stil);
  // padding_bonus = Sprechtempo (negativ = etwas schneller), einstellbar über GRADIUM_TEMPO
  const mitTempo = { text, voice_id: stimme, output_format: 'wav', only_audio: true, json_config: { padding_bonus: Math.max(-4, Math.min(4, einstellungen.gradiumTempo + tempoVersatz)) } };
  const ohneTempo = { text, voice_id: stimme, output_format: 'wav', only_audio: true };

  // Laut Doku heißt der Pfad /speech/tts, in manchen Beispielen /post/speech/tts
  for (const pfad of ['/speech/tts', '/post/speech/tts']) {
    const senden = (inhalt) => hole(einstellungen.gradiumUrl + pfad, {
      method: 'POST',
      headers: kopf({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(inhalt),
    }, 30);
    let antwort = await senden(mitTempo);
    if (antwort.status === 404 || antwort.status === 405) continue;
    // Falls die Tempo-Einstellung abgelehnt wird: ohne sie nochmal
    if (antwort.status === 400 || antwort.status === 422) antwort = await senden(ohneTempo);
    if (!antwort.ok) throw new Error('Gradium TTS: ' + (await fehlerText(antwort)));
    return Buffer.from(await antwort.arrayBuffer());
  }
  throw new Error('Gradium TTS: Pfad nicht gefunden');
}

// WAV-Audio -> Text
// sprache: 'de', 'en' oder 'any' (Gradium erkennt die Sprache selbst)
// woerter: Namen und Begriffe aus dem Familienprofil, die Gradium bevorzugt erkennen soll
async function hoeren(wavPuffer, sprache = 'any', woerter = []) {
  if (!einstellungen.gradiumSchluessel) throw new Error('Gradium ist nicht eingerichtet');
  // temp 0 = immer die wahrscheinlichste Erkennung, delay 16 = etwas mehr Kontext, stabiler
  const genau = { language: sprache, temp: 0, delay_in_frames: 16 };
  if (woerter.length) genau.keywords = { words: woerter.slice(0, 100), boost: 3 };
  const einfach = { language: sprache };

  for (const pfad of ['/speech/asr', '/post/speech/asr']) {
    const senden = (config) => hole(`${einstellungen.gradiumUrl}${pfad}?json_config=${encodeURIComponent(JSON.stringify(config))}`, {
      method: 'POST',
      headers: kopf({ 'Content-Type': 'audio/wav' }),
      body: wavPuffer,
    }, 30);
    let antwort = await senden(genau);
    if (antwort.status === 404 || antwort.status === 405) continue;
    // Falls eine Einstellung abgelehnt wird: nur mit der Sprache nochmal
    if (antwort.status === 400 || antwort.status === 422) antwort = await senden(einfach);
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

// ---------------------------------------------------------------
// Live-Erkennung: Ton geht schon WÄHREND Ingrid spricht an Gradium (WebSocket).
// Wenn sie fertig ist, liegt der Text fast sofort vor, statt erst danach die ganze Datei zu schicken.
// Ton: PCM, 16 kHz, 16 Bit, mono (kommt so vom Gerät).
// ---------------------------------------------------------------
function liveVerfuegbar() {
  return Boolean(einstellungen.gradiumSchluessel) && typeof WebSocket !== 'undefined';
}

function starteLive(sprache = 'any', woerter = []) {
  const url = einstellungen.gradiumUrl.replace(/^http/, 'ws') + '/speech/asr';
  const config = { language: sprache, temp: 0, delay_in_frames: 10 };
  if (woerter.length) config.keywords = { words: woerter.slice(0, 100), boost: 3 };

  const ws = new WebSocket(url, { headers: kopf() });
  const texte = [];
  let bereit = false;
  let geschlossen = false;
  let fehler = null;
  const warteschlange = []; // Ton, der vor "ready" ankommt
  let beiFlush = null;

  ws.onopen = () => ws.send(JSON.stringify({ type: 'setup', model_name: 'default', input_format: 'pcm_16000', json_config: config }));
  ws.onmessage = (e) => {
    let n;
    try { n = JSON.parse(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString()); } catch { return; }
    if (n.type === 'ready') {
      bereit = true;
      while (warteschlange.length) ws.send(warteschlange.shift());
    } else if (n.type === 'text' && n.text) {
      texte.push(n.text);
    } else if (n.type === 'flushed' && beiFlush) {
      beiFlush();
    } else if (n.type === 'error') {
      fehler = new Error('Gradium Live: ' + n.message);
    }
  };
  ws.onerror = () => { fehler = fehler || new Error('Gradium Live: Verbindung fehlgeschlagen'); if (beiFlush) beiFlush(); };
  ws.onclose = () => { geschlossen = true; if (beiFlush) beiFlush(); };

  // Selbstschutz: spätestens nach 60 Sekunden schließen
  const zeitlimit = setTimeout(() => { try { ws.close(); } catch { /* egal */ } }, 60000);

  return {
    sende(pcmPuffer) {
      if (geschlossen || fehler) return;
      const nachricht = JSON.stringify({ type: 'audio', audio: Buffer.from(pcmPuffer).toString('base64') });
      if (bereit) ws.send(nachricht); else warteschlange.push(nachricht);
    },
    // Fertig gesprochen: restlichen Text abholen (höchstens ein paar Sekunden warten)
    async ende(maxMs = 4000) {
      if (fehler) throw fehler;
      if (!geschlossen) {
        await new Promise((fertig) => {
          beiFlush = fertig;
          setTimeout(fertig, maxMs);
          const flush = JSON.stringify({ type: 'flush', flush_id: 1 });
          if (bereit) ws.send(flush); else warteschlange.push(flush);
        });
      }
      clearTimeout(zeitlimit);
      try { ws.send(JSON.stringify({ type: 'end_of_stream' })); ws.close(); } catch { /* egal */ }
      if (fehler && !texte.length) throw fehler;
      return texte.join(' ').replace(/\s+/g, ' ').replace(/\s+([.,!?])/g, '$1').trim();
    },
    abbrechen() {
      clearTimeout(zeitlimit);
      try { ws.close(); } catch { /* egal */ }
    },
  };
}

module.exports = { sprechen, hoeren, stimmeFuer, liveVerfuegbar, starteLive };
