// Gradium: Sprache zu Text (hören) und Text zu Sprache (sprechen).

const einstellungen = require('./einstellungen');

// Guthaben leer? Gradium meldet dann "Insufficient credits". Wir merken uns das 5 Minuten lang,
// damit das Gerät sofort auf die Ersatz-Erkennung und -Stimme umschaltet, statt jedes Mal zu warten.
let leerSeit = 0;
function pruefe(text) {
  if (/insufficient credits|not enough credits|out of credits|quota|payment required/i.test(String(text))) leerSeit = Date.now();
  return String(text);
}
function guthabenLeer() { return Boolean(leerSeit) && Date.now() - leerSeit < 5 * 60 * 1000; }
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

// Amerikanisches Englisch (Lean, 28.11.: die bisherigen klangen alle britisch).
// Beim Start holt der Server die US-Stimmen aus Gradiums Katalog (locale en-us), nach Gradiums Rangfolge:
// warm, froh (Frauenstimmen) und tief (Männerstimme).
let usStimmen = null;
async function ladeUsStimmen() {
  if (!einstellungen.gradiumSchluessel) return null;
  const hol = async (geschlecht) => {
    const a = await hole(`${einstellungen.gradiumUrl}/voices/?include_catalog=true&limit=100&locale=en-us&gender=${geschlecht}`, { headers: kopf() }, 15);
    if (!a.ok) throw new Error('Gradium Stimmen: ' + (await fehlerText(a)));
    const liste = await a.json();
    return (Array.isArray(liste) ? liste : []).filter((v) => v.is_catalog).sort((x, y) => (x.rank ?? 999) - (y.rank ?? 999));
  };
  const [frauen, maenner] = await Promise.all([hol('female'), hol('male')]);
  if (!frauen.length) return null;
  // Ausgesucht aus dem Katalog (ruhig und freundlich, nicht verspielt): Everly, Hadley, Garrett.
  // Fehlt eine davon, nimmt Navia die nach Gradiums Rangfolge nächste.
  const alle = [...frauen, ...maenner];
  const finde = (id, ersatz) => alle.find((v) => v.uid === id) || ersatz;
  const warm = finde('vjFyp2BcCyTlUmYb', frauen[0]);
  const froh = finde('bXwrkHhURL1VFJdG', frauen[1] || frauen[0]);
  const tief = finde('POBHtemksfWQbng0', maenner[0] || frauen[0]);
  usStimmen = { warm: warm.uid, froh: froh.uid, tief: tief.uid, namen: { warm: warm.name, froh: froh.name, tief: tief.name } };
  return usStimmen;
}

// stil: 'warm' | 'froh' | 'tief' oder direkt eine Gradium-Stimmen-ID (aus der Stimmen-Probe)
function stimmeFuer(sprache, stil = 'warm') {
  const liste = sprache === 'de' ? STIMMEN.de : (usStimmen || STIMMEN.en);
  if (stil && typeof stil === 'object') return stil[sprache === 'de' ? 'de' : 'en'] || liste.warm;
  return liste[stil] || liste.warm;
}

// Tempo für Gradium: Grundeinstellung plus Wunsch von Ingrid, in den erlaubten Grenzen
function tempo(tempoVersatz = 0) {
  return Math.max(-4, Math.min(4, einstellungen.gradiumTempo + tempoVersatz));
}

// Text -> WAV-Audio (Buffer)
// tempoVersatz: kleine Anpassung, wenn Ingrid um langsameres oder schnelleres Sprechen bittet (begrenzt)
async function sprechen(text, sprache = 'en', stil = 'warm', tempoVersatz = 0) {
  if (!einstellungen.gradiumSchluessel) throw new Error('Gradium ist nicht eingerichtet');
  const stimme = stimmeFuer(sprache, stil);
  // padding_bonus = Sprechtempo (negativ = etwas schneller), einstellbar über GRADIUM_TEMPO
  const mitTempo = { text, voice_id: stimme, output_format: 'wav', only_audio: true, json_config: { padding_bonus: tempo(tempoVersatz) } };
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
    if (!antwort.ok) throw new Error('Gradium TTS: ' + pruefe(await fehlerText(antwort)));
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
    if (!antwort.ok) throw new Error('Gradium STT: ' + pruefe(await fehlerText(antwort)));

    // Antwort ist NDJSON: eine JSON-Nachricht pro Zeile
    const zeilen = (await antwort.text()).split('\n').filter(Boolean);
    const teile = [];
    for (const zeile of zeilen) {
      try {
        const nachricht = JSON.parse(zeile);
        if (nachricht.type === 'text' && nachricht.text) teile.push(nachricht.text);
        if (nachricht.type === 'error') throw new Error('Gradium STT: ' + pruefe(nachricht.message));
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

// Wann ist Ingrid fertig? Nicht nach einer festen Pause, sondern wenn Gradium sagt:
// "Der Satz ist inhaltlich zu Ende und es kommt nichts mehr." (semantische Satzende-Erkennung)
// Gradium schickt dazu alle 80 ms eine Schätzung (step -> vad -> inactivity_prob).
// Bei "ähm", Denkpausen oder mitten im Satz bleibt die Schätzung niedrig, dann wartet Navia weiter.
const SATZENDE_SCHWELLE = Math.max(0.3, Math.min(0.95, Number(process.env.SATZENDE_SCHWELLE || einstellungen.satzendeSchwelle || 0.6)));
const SATZENDE_SCHRITTE = 3; // so viele 80-ms-Schritte hintereinander über der Schwelle
// Klingt der Satz unfertig, wartet Navia noch etwa 1,3 Sekunden länger
const LANGE_PAUSE_SCHRITTE = 16;
// Wörter, nach denen ein Satz fast nie zu Ende ist (Englisch und Deutsch)
const UNFERTIG = new Set(('a an the and or but so because about of to for with without in on at from by into '
  + 'my your his her our their its this that these those is are was were am be been have has had do does did '
  + 'will would can could should might must i you he she we they it if when while then than like just very really '
  + 'um uh er erm hmm also think thought want wanted going maybe '
  + 'der die das den dem des ein eine einen einem einer und oder aber weil dass wenn als ob mit von zu für auf an in '
  + 'bei nach aus über unter um mein meine meinen meinem dein deine sein seine ihr ihre ist sind war waren bin hab habe '
  + 'hat hatte wollte will kann könnte würde ich du er sie wir es so dann denn also ähm äh hm vielleicht').split(' '));

// Kurze Sätze, die trotzdem fertig sind (Antworten auf Rückfragen, Notruf)
const KURZ_FERTIG = /^(yes|yeah|yep|no|nope|okay|ok|sure|thanks|thank you|help|help me|stop|ja|jo|jep|nein|nö|danke|danke schön|hilfe|hilf mir|stopp|genau|richtig|gerne|gern|tschüss|bye)[.!?…]*$/i;

// feinschliff: nur zum Messen und Einstellen ({ schwelle, delay }), sonst die Standardwerte
function starteLive(sprache = 'any', woerter = [], feinschliff = {}) {
  const url = einstellungen.gradiumUrl.replace(/^http/, 'ws') + '/speech/asr';
  const ERLAUBT = [7, 8, 10, 12, 14, 16];
  const delay = ERLAUBT.includes(Number(feinschliff.delay)) ? Number(feinschliff.delay) : 8;
  const schwelle = Number(feinschliff.schwelle) > 0.2 && Number(feinschliff.schwelle) < 0.95 ? Number(feinschliff.schwelle) : SATZENDE_SCHWELLE;
  const config = { language: sprache, temp: 0, delay_in_frames: delay };
  if (woerter.length) config.keywords = { words: woerter.slice(0, 100), boost: 3 };

  const ws = new WebSocket(url, { headers: kopf() });
  const texte = [];
  let bereit = false;
  let geschlossen = false;
  let fehler = null;
  const warteschlange = []; // Ton, der vor "ready" ankommt
  let beiFlush = null;
  let flushNr = 0; // jede Anfrage "gib mir den Text bis jetzt" bekommt eine Nummer
  let offenerFlush = 0; // Nummer, auf deren Antwort wir warten (0 = keine)
  let geflusht = false; // Text ist bis zum letzten Flush vollständig da
  let ruhigeSchritte = 0;
  let pruefung = null; // 'laeuft' | 'offen' (Satz klang noch nicht fertig) | null
  let satzEnde = false; // Gradium meint: Ingrid ist fertig
  let ruhe = 0; // letzte Schätzung (0 bis 1), nur zum Messen
  let hatVad = false;
  let tonMs = 0; // so viel Ton ist schon angekommen
  const mess = {}; // Zeitpunkte (Tonzeit in ms) für die Feinabstimmung
  let flushStart = 0;

  function schickeFlush() {
    flushStart = Date.now();
    flushNr++;
    offenerFlush = flushNr;
    geflusht = false;
    const flush = JSON.stringify({ type: 'flush', flush_id: flushNr });
    if (bereit) ws.send(flush); else warteschlange.push(flush);
  }
  const gesamtText = () => texte.join(' ').replace(/\s+/g, ' ').replace(/\s+([.,!?])/g, '$1').trim();
  // Klingt der Text wie ein fertiger Satz? Satzzeichen am Ende, oder zumindest kein Wort,
  // nach dem sicher noch etwas kommt ("about", "and", "my", "weil", "und" ...)
  const klingtFertig = () => {
    const t = gesamtText();
    // Ein oder zwei Wörter ("Hey", "Navia", "Also, ...") sind fast immer nur der Anfang: dann auf die lange Pause warten.
    // Ausnahme: kurze ganze Antworten wie "Ja", "Nein", "Danke", "Hilfe".
    const anzahl = (t.match(/[\p{L}\p{N}']+/gu) || []).length;
    if (anzahl < 3 && !KURZ_FERTIG.test(t)) return false;
    if (/[.!?…]["”'»)]?$/.test(t)) return true;
    const letztes = (t.toLowerCase().match(/[\p{L}']+$/u) || [''])[0];
    return Boolean(letztes) && !UNFERTIG.has(letztes);
  };

  ws.onopen = () => ws.send(JSON.stringify({ type: 'setup', model_name: 'default', input_format: 'pcm_16000', json_config: config }));
  ws.onmessage = (e) => {
    let n;
    try { n = JSON.parse(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString()); } catch { return; }
    if (n.type === 'ready') {
      bereit = true;
      while (warteschlange.length) ws.send(warteschlange.shift());
    } else if (n.type === 'text' && n.text) {
      texte.push(n.text);
    } else if ((n.type === 'step' || n.type === 'vad') && Array.isArray(n.vad) && n.vad.length) {
      hatVad = true;
      // Die längste Vorausschau ist die verlässlichste
      ruhe = Number(n.vad[n.vad.length - 1].inactivity_prob) || 0;
      if (ruhe > schwelle) ruhigeSchritte++;
      else {
        ruhigeSchritte = 0;
        if (pruefung === 'offen') pruefung = null; // sie redet weiter: von vorn
      }
      if (satzEnde || !texte.length) return;
      // Schritt 1: Gradium hält den Satz für beendet. Erst den Text bis hierher holen und ansehen.
      if (!pruefung && ruhigeSchritte >= SATZENDE_SCHRITTE) { pruefung = 'laeuft'; mess.pruefung = tonMs; schickeFlush(); }
      // Schritt 3: Satz klang unfertig ("I was thinking about ..."), aber jetzt ist lange Ruhe: doch fertig
      if (pruefung === 'offen' && ruhigeSchritte >= SATZENDE_SCHRITTE + LANGE_PAUSE_SCHRITTE) { satzEnde = true; mess.ende = tonMs; }
    } else if (n.type === 'flushed') {
      if (Number(n.flush_id) === offenerFlush || !n.flush_id) { geflusht = true; offenerFlush = 0; }
      // Schritt 2: Endet der Text mit einem Satzzeichen, ist sie fertig. Sonst noch warten.
      mess.flushMs = Date.now() - flushStart;
      if (pruefung === 'laeuft') {
        if (klingtFertig()) { satzEnde = true; mess.ende = tonMs; } else pruefung = 'offen';
      }
      if (beiFlush) beiFlush();
    } else if (n.type === 'error') {
      fehler = new Error('Gradium Live: ' + pruefe(n.message));
    }
  };
  ws.onerror = () => { fehler = fehler || new Error('Gradium Live: Verbindung fehlgeschlagen'); if (beiFlush) beiFlush(); };
  ws.onclose = () => { geschlossen = true; if (beiFlush) beiFlush(); };

  // Selbstschutz: spätestens nach 60 Sekunden schließen
  const zeitlimit = setTimeout(() => { try { ws.close(); } catch { /* egal */ } }, 60000);

  return {
    sende(pcmPuffer) {
      if (geschlossen || fehler) return;
      tonMs += Buffer.byteLength(pcmPuffer) / 32; // 16 kHz, 16 Bit: 32 Bytes pro Millisekunde
      const nachricht = JSON.stringify({ type: 'audio', audio: Buffer.from(pcmPuffer).toString('base64') });
      if (bereit) ws.send(nachricht); else warteschlange.push(nachricht);
    },
    // Für das Gerät: ist Ingrid laut Gradium fertig?
    zustand() { return { ende: satzEnde, vad: hatVad, ruhe: Math.round(ruhe * 100) / 100, woerter: texte.length, pruefung, mess }; },
    // Fertig gesprochen: restlichen Text abholen (höchstens ein paar Sekunden warten)
    async ende(maxMs = 3000) {
      if (fehler) throw fehler;
      // Text ist schon vollständig, wenn Gradium das Satzende gemeldet hat und der Flush zurück ist
      if (!geschlossen && !(satzEnde && geflusht)) {
        await new Promise((fertig) => {
          beiFlush = () => { if (geflusht || geschlossen || fehler) fertig(); };
          setTimeout(fertig, maxMs);
          if (!offenerFlush) schickeFlush();
        });
      }
      clearTimeout(zeitlimit);
      try { ws.send(JSON.stringify({ type: 'end_of_stream' })); ws.close(); } catch { /* egal */ }
      if (fehler && !texte.length) throw fehler;
      return gesamtText();
    },
    abbrechen() {
      clearTimeout(zeitlimit);
      try { ws.close(); } catch { /* egal */ }
    },
  };
}

// ---------------------------------------------------------------
// Stimme als Strom: Gradium schickt den Ton in Stücken von 80 ms, während der Rest noch entsteht.
// So fängt Navia nach etwa einer Viertelsekunde an zu sprechen statt nach zwei Sekunden.
// Die Verbindung wird schon geöffnet, während Gemini noch nachdenkt (vorbereiten),
// der Text kommt später (sprich). Ton: PCM, 48 kHz, 16 Bit, mono.
// ---------------------------------------------------------------
const STROM_RATE = 48000;

function starteStimme(sprache = 'en', stil = 'warm', tempoVersatz = 0) {
  const url = einstellungen.gradiumUrl.replace(/^http/, 'ws') + '/speech/tts';
  const ws = new WebSocket(url, { headers: kopf() });
  const stuecke = []; // Ton, den noch niemand abgeholt hat
  let zuhoerer = null; // { stueck(buf), ende(fehler) }
  let bereit = false;
  let fertig = false;
  let fehler = null;
  let textGeschickt = false;
  const warteschlange = [];

  function schicke(nachricht) {
    const roh = JSON.stringify(nachricht);
    if (bereit) ws.send(roh); else warteschlange.push(roh);
  }
  function beende(f) {
    if (fertig) return;
    fertig = true;
    if (f && !fehler) fehler = f;
    clearTimeout(zeitlimit);
    try { ws.close(); } catch { /* egal */ }
    if (zuhoerer) zuhoerer.ende(fehler);
  }

  ws.onopen = () => ws.send(JSON.stringify({
    type: 'setup',
    voice_id: stimmeFuer(sprache, stil),
    model_name: einstellungen.gradiumTtsModell || 'default',
    output_format: 'pcm',
    json_config: { padding_bonus: tempo(tempoVersatz) },
  }));
  ws.onmessage = (e) => {
    let n;
    try { n = JSON.parse(typeof e.data === 'string' ? e.data : Buffer.from(e.data).toString()); } catch { return; }
    if (n.type === 'ready') {
      bereit = true;
      while (warteschlange.length) ws.send(warteschlange.shift());
    } else if (n.type === 'audio' && n.audio) {
      const ton = Buffer.from(n.audio, 'base64');
      if (zuhoerer) zuhoerer.stueck(ton); else stuecke.push(ton);
    } else if (n.type === 'end_of_stream') {
      beende(null);
    } else if (n.type === 'error') {
      beende(new Error('Gradium TTS Strom: ' + pruefe(n.message)));
    }
  };
  ws.onerror = () => beende(new Error('Gradium TTS Strom: Verbindung fehlgeschlagen'));
  ws.onclose = () => beende(textGeschickt ? null : new Error('Gradium TTS Strom: geschlossen'));

  // Selbstschutz: Holt niemand den Ton ab, nach 40 Sekunden schließen
  const zeitlimit = setTimeout(() => beende(new Error('Gradium TTS Strom: Zeit abgelaufen')), 40000);

  return {
    rate: STROM_RATE,
    // Den ganzen Text auf einmal schicken, dann "fertig"
    sprich(text) {
      if (textGeschickt || fertig) return;
      textGeschickt = true;
      schicke({ type: 'text', text: String(text).slice(0, 1200) });
      schicke({ type: 'end_of_stream' });
    },
    // Ton abholen: erst alles Bisherige, dann jedes neue Stück sofort
    hoerZu(beiStueck, beiEnde) {
      while (stuecke.length) beiStueck(stuecke.shift());
      if (fertig) return beiEnde(fehler);
      zuhoerer = { stueck: beiStueck, ende: beiEnde };
    },
    abbrechen() { beende(new Error('abgebrochen')); },
    fertig: () => fertig,
  };
}

// Alle Stimmen aus dem Gradium-Katalog für eine Sprache (für die Stimmen-Probe)
async function stimmenListe(sprache = 'en') {
  if (!einstellungen.gradiumSchluessel) throw new Error('Gradium ist nicht eingerichtet');
  const ort = sprache === 'de' ? 'de-de' : 'en-us'; // Englisch: nur amerikanische Stimmen
  const antwort = await hole(`${einstellungen.gradiumUrl}/voices/?include_catalog=true&limit=200&locale=${ort}`, { headers: kopf() }, 15);
  if (!antwort.ok) throw new Error('Gradium Stimmen: ' + (await fehlerText(antwort)));
  const liste = await antwort.json();
  return (Array.isArray(liste) ? liste : [])
    .filter((v) => v.is_catalog)
    .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
    .map((v) => ({ id: v.uid, name: v.name, beschreibung: v.description || '', merkmale: (v.tags || []).map((t) => t.value).join(', ') }));
}

module.exports = { guthabenLeer, sprechen, hoeren, stimmeFuer, liveVerfuegbar, starteLive, starteStimme, stimmenListe, ladeUsStimmen, usStimmen: () => usStimmen };
