// Navia Server
// Start: node server.js   (oder Doppelklick auf "NAVIA STARTEN.bat")
//
// Seiten (Englisch, Deutsch mit ?lang=de):
//   /demo    Gerät und Familien-App nebeneinander (für Bühne und Video)
//   /navia   das Gerät bei Ingrid
//   /app     die Familien-App für Anna (Login mit SMS-Code)

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const einstellungen = require('./lib/einstellungen');
const netz = require('./lib/netz');
const absicht = require('./lib/absicht');
const gemini = require('./lib/gemini');
const gradium = require('./lib/gradium');
const vonage = require('./lib/vonage');
const clickhouse = require('./lib/clickhouse');
const speicher = require('./lib/speicher');
const sprache = require('./lib/sprache');

const S = einstellungen;
const OEFFENTLICH = path.join(__dirname, 'public');

// Platzhalter für die festen Sätze
function namen() {
  const p = speicher.holeProfil();
  return { senior: S.seniorName, familie: S.familieName, navia: S.naviaName, medikamentDe: p.medikament, medikamentEn: p.medikamentEn || 'evening pill' };
}

// Sprache, in der Ingrid zuletzt gesprochen hat (für Erinnerungen und Notruf)
let letzteSprache = S.sprache === 'de' ? 'de' : 'en';

// ---------------------------------------------------------------
// Live-Updates (Server-Sent Events) an Gerät, Familien-App und Demo
// ---------------------------------------------------------------
const zuhoerer = { geraet: new Set(), familie: new Set(), demo: new Set() };

function sende(gruppe, typ, daten) {
  const nachricht = `event: ${typ}\ndata: ${JSON.stringify(daten)}\n\n`;
  for (const antwort of zuhoerer[gruppe]) antwort.write(nachricht);
}

function oeffentlicherStatus() {
  const st = speicher.holeStatus();
  const profil = speicher.holeProfil();
  let ampel = st.zuletztGesprochen || st.medikament.zustand === 'genommen' ? 'gut' : 'still';
  if (st.medikament.zustand !== 'genommen' && st.medikament.familieInformiert) ampel = 'tablette';
  if (st.notfall) ampel = 'notfall';
  return {
    ampel,
    senior: S.seniorName,
    familie: S.familieName,
    navia: S.naviaName,
    seniorTelefon: S.seniorTelefon ? '+' + vonage.normalisiereNummer(S.seniorTelefon) : null,
    medikament: { name: profil.medikament, nameEn: profil.medikamentEn, uhrzeit: profil.medikamentUhrzeit, ...st.medikament },
    zuletztGesprochen: st.zuletztGesprochen,
    notfall: st.notfall,
    idee: speicher.ideeHeute(),
    ideen: speicher.alleIdeen(), // weitere Gesprächsthemen aus dem Profil
    ereignisse: st.ereignisse.slice(-12).reverse(), // nur Labels, nie Gesprächsinhalte
    geraet: { farbe: profil.farbe, raum: profil.raum }, // welche Navia bei Ingrid steht
    offline: netz.istOffline(),
  };
}

// Ohne Internet kommt bei Anna nichts an: sie sieht den letzten Stand von vor dem Ausfall.
let familienStand = null;

function familienStatus() {
  if (netz.istOffline() && familienStand) return familienStand;
  familienStand = oeffentlicherStatus();
  return familienStand;
}

function statusVerteilen() {
  sende('demo', 'status', oeffentlicherStatus());
  sende('geraet', 'status', { offline: netz.istOffline() });
  if (netz.istOffline()) return; // der Status verlässt die Wohnung erst, wenn das Netz zurück ist
  sende('familie', 'status', familienStatus());
}

// Ereignis merken: lokal und (wenn eingerichtet) in ClickHouse
function ereignis(art, text) {
  speicher.ereignis(art, text);
  if (!netz.istOffline()) clickhouse.speichere(S.seniorName, art, text).catch((f) => console.log('ClickHouse:', f.message));
}

// ---------------------------------------------------------------
// Gespräch: Verlauf nur im Arbeitsspeicher, nach 30 Minuten Stille vergessen
// ---------------------------------------------------------------
let verlauf = [];
let letzteAktivitaet = 0;
let letztesGeredetEreignis = 0;

function merke(role, text) {
  if (Date.now() - letzteAktivitaet > 30 * 60 * 1000) verlauf = [];
  letzteAktivitaet = Date.now();
  verlauf.push({ role, text });
  verlauf = verlauf.slice(-12);
}

// ---------------------------------------------------------------
// Notfall: Anna anrufen (Vonage Voice) und per SMS informieren. Ohne Netz: später nachholen.
// ---------------------------------------------------------------
let meldungLaeuft = false;

async function notfallMelden() {
  const st = speicher.holeStatus();
  if (!st.notfall) return false;
  if (st.notfall.gemeldet) return true;
  if (netz.istOffline() || meldungLaeuft) return false;
  if (!S.familieTelefon) {
    console.log('Notfall: ANNA_TELEFON fehlt in schluessel.txt, kein Anruf möglich');
    return false;
  }
  meldungLaeuft = true;
  const n = namen();
  const lang = st.notfall.sprache || letzteSprache;
  const wege = [];
  try {
    if (vonage.anrufEingerichtet()) {
      try {
        await vonage.rufeAn(S.familieTelefon, sprache.satz('anrufAnsage', lang, n), lang);
        wege.push('anruf');
      } catch (f) { console.log('Notruf-Anruf:', f.message); }
    }
    if (vonage.eingerichtet()) {
      try {
        await vonage.sendeSms(S.familieTelefon, sprache.satz('smsNotfall', lang, n));
        wege.push('sms');
      } catch (f) { console.log('Notfall-SMS:', f.message); }
    }
  } finally {
    meldungLaeuft = false;
  }
  if (!wege.length) return false;
  speicher.aendereStatus((s) => { if (s.notfall) { s.notfall.gemeldet = true; s.notfall.wege = wege; s.notfall.gemeldetUm = new Date().toISOString(); } });
  ereignis(wege.includes('anruf') ? 'anna_angerufen' : 'anna_sms', wege.join('+'));
  statusVerteilen();
  return true;
}

// Alle 15 Sekunden: offenen Notfall erneut melden (z.B. wenn das WLAN zurück ist)
setInterval(() => { notfallMelden(); }, 15000);

// ---------------------------------------------------------------
// Tablette: zur Uhrzeit erinnern, nach 30 Minuten nachfragen, nach 60 Minuten Anna informieren
// ---------------------------------------------------------------
let zeitVersatzMinuten = 0; // Demo: "+30 min"

function minutenSeitFaellig() {
  const [h, m] = speicher.holeProfil().medikamentUhrzeit.split(':').map(Number);
  const berlin = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Berlin' }));
  return berlin.getHours() * 60 + berlin.getMinutes() - (h * 60 + m);
}

function minutenSeitErinnerung() {
  const st = speicher.holeStatus();
  if (!st.medikament.ersteErinnerung) return 0;
  return (Date.now() - new Date(st.medikament.ersteErinnerung).getTime()) / 60000 + zeitVersatzMinuten;
}

function erinnere(art = 'erinnerung') {
  const text = sprache.satz(art, letzteSprache, namen());
  speicher.aendereStatus((s) => {
    s.medikament.erinnert += 1;
    if (!s.medikament.ersteErinnerung) s.medikament.ersteErinnerung = new Date().toISOString();
  });
  ereignis(art, '');
  merke('model', text);
  sende('geraet', 'sagen', { text, grund: art, sprache: letzteSprache });
  statusVerteilen();
}

async function tablettePruefen() {
  const st = speicher.holeStatus();
  if (st.medikament.zustand === 'genommen') return;
  if (st.medikament.erinnert === 0) {
    const m = minutenSeitFaellig();
    if (m >= 0 && m < 10) erinnere();
    return;
  }
  const minuten = minutenSeitErinnerung();
  if (minuten >= 30 && st.medikament.erinnert === 1) return erinnere('nachfrage');
  if (minuten >= 60 && !st.medikament.familieInformiert) {
    speicher.aendereStatus((s) => { s.medikament.familieInformiert = true; });
    ereignis('tablette_offen', '');
    statusVerteilen();
    if (S.familieTelefon && vonage.eingerichtet() && !netz.istOffline()) {
      vonage.sendeSms(S.familieTelefon, sprache.satz('smsTablette', letzteSprache, namen()))
        .catch((f) => console.log('SMS Tablette:', f.message));
    }
  }
}
setInterval(() => { tablettePruefen(); }, 30000);

// ---------------------------------------------------------------
// Der Kern: Ingrid hat etwas gesagt
// ---------------------------------------------------------------
async function verarbeiteSatz(text, spracheHinweis) {
  const lang = sprache.erkenne(text, spracheHinweis || letzteSprache);
  letzteSprache = lang;
  const n = namen();

  // 1. Sicherheitsmodell, lokal auf dem Gerät (kein Internet nötig)
  const erkannt = await absicht.erkenneAbsicht(text);
  sende('demo', 'absicht', { label: erkannt.label, quelle: erkannt.quelle, ms: erkannt.ms });
  speicher.aendereStatus((s) => { s.zuletztGesprochen = new Date().toISOString(); });
  if (Date.now() - letztesGeredetEreignis > 10 * 60 * 1000) { // höchstens alle 10 Minuten
    letztesGeredetEreignis = Date.now();
    ereignis('geredet', '');
  }

  let antwort;
  let herkunft = 'fest';

  if (erkannt.label === 'NOTFALL') {
    speicher.aendereStatus((s) => { s.notfall = { zeit: new Date().toISOString(), gemeldet: false, sprache: lang }; });
    ereignis('notfall', '');
    statusVerteilen();
    const gemeldet = await notfallMelden();
    antwort = netz.istOffline() ? sprache.satz('notfallOffline', lang, n) : gemeldet ? sprache.satz('notfallAnruf', lang, n) : sprache.satz('notfallVersuch', lang, n);
  } else if (erkannt.label === 'TABLETTE_GENOMMEN') {
    speicher.aendereStatus((s) => { s.medikament.zustand = 'genommen'; s.medikament.zeit = new Date().toISOString(); });
    ereignis('tablette_genommen', '');
    statusVerteilen();
    antwort = sprache.satz('genommen', lang, n);
  } else if (erkannt.label === 'NOCH_NICHT') {
    speicher.aendereStatus((s) => {
      if (s.medikament.zustand !== 'genommen') s.medikament.zustand = 'spaeter';
      if (!s.medikament.ersteErinnerung) { s.medikament.ersteErinnerung = new Date().toISOString(); s.medikament.erinnert = Math.max(1, s.medikament.erinnert); }
    });
    statusVerteilen();
    antwort = sprache.satz('nochNicht', lang, n);
  } else {
    // 2. Normales Gespräch: Gemini in der Cloud (mit Tavily-Suche)
    try {
      const ergebnis = await gemini.antworte({ verlauf, text, profil: speicher.holeProfil(), status: speicher.holeStatus(), sprache: lang });
      antwort = ergebnis.text || sprache.satz('fehler', lang, n);
      herkunft = 'gemini';
    } catch (fehler) {
      if (!fehler.offline) console.log('Gemini:', fehler.message);
      // Ohne Gemini: kurze Antwort aus dem Familienprofil, damit das Gespräch weitergeht
      const ersatz = sprache.ersatzAntwort(text, lang, n);
      if (ersatz) { antwort = ersatz; herkunft = 'ersatz'; }
      else antwort = fehler.offline ? sprache.satz('offlinePlaudern', lang, n) : sprache.satz('fehler', lang, n);
    }
    statusVerteilen();
  }

  merke('user', text);
  merke('model', antwort);
  return { antwort, absicht: erkannt.label, quelle: erkannt.quelle, ms: erkannt.ms, herkunft, sprache: lang };
}

// ---------------------------------------------------------------
// Login der Familie: SMS-Code über Vonage Verify (2FA)
// Ohne Vonage-Schlüssel: simulierte SMS mit Zufallscode, klar als Demo markiert.
// ---------------------------------------------------------------
const sitzungen = new Map(); // token -> ablauf
const loginVersuche = []; // Zeitstempel, gegen Missbrauch (SMS-Pumping)
let offeneAnfrage = null; // { id | code, ablauf, fehlversuche }

function neueSitzung() {
  const token = crypto.randomBytes(32).toString('hex');
  sitzungen.set(token, Date.now() + 12 * 60 * 60 * 1000);
  return token;
}

function hatSitzung(anfrage) {
  const keks = String(anfrage.headers.cookie || '').split(';').map((k) => k.trim()).find((k) => k.startsWith('navia_sitzung='));
  if (!keks) return false;
  const token = keks.slice('navia_sitzung='.length);
  const ablauf = sitzungen.get(token);
  if (!ablauf || ablauf < Date.now()) { sitzungen.delete(token); return false; }
  return true;
}

function sitzungsKeks(token) {
  return `navia_sitzung=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${12 * 60 * 60}`;
}

// Anfrage kommt direkt von diesem Rechner (nicht über einen Proxy)?
function vonDiesemRechner(anfrage) {
  const ip = anfrage.socket.remoteAddress || '';
  const lokal = ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
  return lokal && !anfrage.headers['x-forwarded-for'];
}

function verdeckt(nummer) {
  const n = vonage.normalisiereNummer(nummer);
  return n.length > 6 ? '+' + n.slice(0, 4) + ' ••• ' + n.slice(-3) : '•••';
}

// ---------------------------------------------------------------
// HTTP-Hilfen
// ---------------------------------------------------------------
const TYPEN = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp4': 'video/mp4',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
};

function sicherheitsKoepfe(antwort) {
  antwort.setHeader('X-Content-Type-Options', 'nosniff');
  antwort.setHeader('Referrer-Policy', 'no-referrer');
  // Einbetten nur durch uns selbst und das Pitch-Deck (eigener Port)
  antwort.setHeader('Content-Security-Policy',
    `default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'self' ${S.deckHerkunft}`);
  antwort.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
}

function json(antwort, code, daten, extraKoepfe = {}) {
  antwort.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extraKoepfe });
  antwort.end(JSON.stringify(daten));
}

// Anfrage-Körper lesen, mit Größenlimit
function lesen(anfrage, maxBytes = 64 * 1024) {
  return new Promise((ok, nein) => {
    const teile = [];
    let groesse = 0;
    anfrage.on('data', (teil) => {
      groesse += teil.length;
      if (groesse > maxBytes) { nein(new Error('zu groß')); anfrage.destroy(); return; }
      teile.push(teil);
    });
    anfrage.on('end', () => ok(Buffer.concat(teile)));
    anfrage.on('error', nein);
  });
}

async function leseJson(anfrage) {
  const puffer = await lesen(anfrage);
  try { return JSON.parse(puffer.toString('utf8') || '{}'); } catch { return {}; }
}

function dateiSenden(antwort, relativ) {
  const ziel = path.normalize(path.join(OEFFENTLICH, relativ));
  if (!ziel.startsWith(OEFFENTLICH + path.sep)) { antwort.writeHead(403); return antwort.end(); } // kein ../
  fs.readFile(ziel, (fehler, inhalt) => {
    if (fehler) { antwort.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return antwort.end('Not found'); }
    antwort.writeHead(200, { 'Content-Type': TYPEN[path.extname(ziel)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    antwort.end(inhalt);
  });
}

// Nur Anfragen von unserer eigenen Seite annehmen (Schutz vor CSRF)
function gleicheHerkunft(anfrage) {
  const herkunft = anfrage.headers.origin;
  if (!herkunft) return true;
  return herkunft === `http://${anfrage.headers.host}` || herkunft === `https://${anfrage.headers.host}`;
}

function sseStart(anfrage, antwort, gruppe) {
  antwort.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
  antwort.write(': hallo\n\n');
  zuhoerer[gruppe].add(antwort);
  const puls = setInterval(() => antwort.write(': puls\n\n'), 20000);
  anfrage.on('close', () => { clearInterval(puls); zuhoerer[gruppe].delete(antwort); });
}

// ---------------------------------------------------------------
// Routen
// ---------------------------------------------------------------
async function route(anfrage, antwort) {
  const url = new URL(anfrage.url, 'http://localhost');
  const weg = url.pathname;
  const methode = anfrage.method;

  // Seiten
  // Das Pitch-Deck fragt hier, ob die Demo läuft
  if (methode === 'GET' && weg === '/api/info') return json(antwort, 200, { navia: true });
  if (methode === 'GET' && (weg === '/' || weg === '/demo' || weg === '/demo/')) return dateiSenden(antwort, 'demo.html'); // /demo/ ruft das Pitch-Deck auf
  if (methode === 'GET' && weg === '/navia') return dateiSenden(antwort, 'navia.html');
  if (methode === 'GET' && weg === '/app') return dateiSenden(antwort, 'app.html');
  if (methode === 'GET' && !weg.startsWith('/api/')) return dateiSenden(antwort, weg.slice(1));

  if (methode === 'POST' && !gleicheHerkunft(anfrage)) return json(antwort, 403, { fehler: 'Fremde Herkunft' });

  // --- Status: welche Partner sind echt verbunden ---
  if (methode === 'GET' && weg === '/api/status') {
    const ollama = await absicht.pruefeOllama();
    return json(antwort, 200, {
      dienste: { ...S.dienste(), vonageAnruf: vonage.anrufEingerichtet() },
      ollama: { laeuft: ollama.laeuft, modellDa: ollama.modellDa, modell: S.ollamaModell },
      offline: netz.istOffline(), senior: S.seniorName, navia: S.naviaName, familie: S.familieName,
      sprache: letzteSprache, hallo: { en: sprache.satz('hallo', 'en', namen()), de: sprache.satz('hallo', 'de', namen()) },
    });
  }

  // --- Gerät ---
  if (methode === 'GET' && weg === '/api/geraet/live') return sseStart(anfrage, antwort, 'geraet');

  if (methode === 'POST' && weg === '/api/geraet/hoeren') {
    // WAV-Aufnahme vom Mikrofon -> Text (Gradium)
    try {
      const wav = await lesen(anfrage, 3 * 1024 * 1024);
      const hinweis = ['de', 'en'].includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'any';
      const text = await gradium.hoeren(wav, hinweis);
      return json(antwort, 200, { text });
    } catch (fehler) {
      if (!fehler.offline) console.log('Gradium STT:', fehler.message);
      return json(antwort, fehler.offline ? 503 : 502, { fehler: fehler.offline ? 'offline' : 'stt' });
    }
  }

  if (methode === 'POST' && weg === '/api/geraet/sagen') {
    const { text, lang } = await leseJson(anfrage);
    const satzText = String(text || '').trim().slice(0, 500);
    if (!satzText) return json(antwort, 400, { fehler: 'Kein Text' });
    return json(antwort, 200, await verarbeiteSatz(satzText, ['de', 'en'].includes(lang) ? lang : null));
  }

  if (methode === 'POST' && weg === '/api/geraet/stimme') {
    // Text -> Sprache (Gradium). 204 = Gerät nimmt die eingebaute Browser-Stimme.
    const { text, lang } = await leseJson(anfrage);
    try {
      const wav = await gradium.sprechen(String(text || '').slice(0, 600), lang === 'de' ? 'de' : 'en');
      antwort.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' });
      return antwort.end(wav);
    } catch (fehler) {
      if (!fehler.offline) console.log('Gradium TTS:', fehler.message);
      antwort.writeHead(204);
      return antwort.end();
    }
  }

  // --- Familien-App: Login ---
  if (methode === 'POST' && weg === '/api/login/start') {
    const { telefon } = await leseJson(anfrage);
    if (!S.familieTelefon) return json(antwort, 400, { fehler: 'ANNA_TELEFON is not set in schluessel.txt' });
    // Nur die hinterlegte Nummer bekommt einen Code
    if (vonage.normalisiereNummer(telefon) !== vonage.normalisiereNummer(S.familieTelefon)) {
      return json(antwort, 403, { fehler: 'This number is not registered with Navia.' });
    }
    const jetzt = Date.now();
    while (loginVersuche.length && loginVersuche[0] < jetzt - 10 * 60000) loginVersuche.shift();
    if (loginVersuche.length >= 3) return json(antwort, 429, { fehler: 'Too many attempts. Please try again in 10 minutes.' });
    loginVersuche.push(jetzt);

    if (!vonage.eingerichtet()) {
      // Demo ohne Vonage: Code wird als simulierte SMS im Handy angezeigt
      const code = String(crypto.randomInt(100000, 1000000));
      offeneAnfrage = { code, ablauf: jetzt + 5 * 60000, fehlversuche: 0 };
      return json(antwort, 200, { ok: true, an: verdeckt(S.familieTelefon), demoSms: code });
    }
    try {
      const id = await vonage.starteVerifizierung(S.familieTelefon);
      offeneAnfrage = { id, ablauf: jetzt + 5 * 60000, fehlversuche: 0 };
      return json(antwort, 200, { ok: true, an: verdeckt(S.familieTelefon) });
    } catch (fehler) {
      console.log('Login:', fehler.message);
      return json(antwort, 502, { fehler: 'The SMS could not be sent.' });
    }
  }

  if (methode === 'POST' && weg === '/api/login/pruefen') {
    const { code } = await leseJson(anfrage);
    const c = String(code || '').trim();
    if (!offeneAnfrage || offeneAnfrage.ablauf < Date.now()) return json(antwort, 400, { fehler: 'The code has expired. Please request a new one.' });
    if (!/^\d{4,10}$/.test(c)) return json(antwort, 400, { fehler: 'Please enter the digits only.' });
    try {
      const richtig = offeneAnfrage.code
        ? crypto.timingSafeEqual(Buffer.from(c.padEnd(10)), Buffer.from(offeneAnfrage.code.padEnd(10)))
        : await vonage.pruefeCode(offeneAnfrage.id, c);
      if (!richtig) {
        offeneAnfrage.fehlversuche += 1;
        if (offeneAnfrage.fehlversuche >= 3) offeneAnfrage = null;
        return json(antwort, 401, { fehler: 'That code is not right.' });
      }
      offeneAnfrage = null;
      return json(antwort, 200, { ok: true }, { 'Set-Cookie': sitzungsKeks(neueSitzung()) });
    } catch (fehler) {
      console.log('Login prüfen:', fehler.message);
      return json(antwort, 502, { fehler: 'Cannot check the code right now.' });
    }
  }

  if (methode === 'POST' && weg === '/api/login/lokal') {
    // Pitch-Laptop: nur wenn ausdrücklich eingeschaltet und die Anfrage von diesem Rechner kommt
    if (!S.lokalOhneLogin || !vonDiesemRechner(anfrage)) return json(antwort, 403, { fehler: 'Not allowed' });
    return json(antwort, 200, { ok: true }, { 'Set-Cookie': sitzungsKeks(neueSitzung()) });
  }

  if (methode === 'GET' && weg === '/api/login/ich') {
    return json(antwort, 200, { angemeldet: hatSitzung(anfrage), lokal: S.lokalOhneLogin && vonDiesemRechner(anfrage), echteSms: vonage.eingerichtet() });
  }

  // --- Ab hier nur mit Login ---
  if (weg.startsWith('/api/familie/')) {
    if (!hatSitzung(anfrage)) return json(antwort, 401, { fehler: 'Please sign in' });

    if (methode === 'GET' && weg === '/api/familie/status') return json(antwort, 200, familienStatus());
    if (methode === 'GET' && weg === '/api/familie/live') {
      sseStart(anfrage, antwort, 'familie');
      antwort.write(`event: status\ndata: ${JSON.stringify(familienStatus())}\n\n`);
      return;
    }
    if (methode === 'GET' && weg === '/api/familie/zeitleiste') {
      // Aus ClickHouse, falls eingerichtet (sonst null)
      const zeilen = netz.istOffline() ? null : await clickhouse.heute(S.seniorName).catch(() => null);
      return json(antwort, 200, { quelle: zeilen ? 'clickhouse' : 'lokal', zeilen });
    }
    // Profil: was Navia über Ingrid weiß (von der Familie eingetragen, nie aus Gesprächen)
    if (methode === 'GET' && weg === '/api/familie/profil') return json(antwort, 200, speicher.holeProfil());
    if (methode === 'POST' && weg === '/api/familie/profil') {
      const neu = speicher.speichereProfil(await leseJson(anfrage));
      statusVerteilen();
      return json(antwort, 200, neu);
    }
    if (methode === 'POST' && weg === '/api/familie/notfall-erledigt') {
      speicher.aendereStatus((s) => { s.notfall = null; });
      ereignis('notfall_erledigt', '');
      statusVerteilen();
      return json(antwort, 200, { ok: true });
    }
    if (methode === 'POST' && weg === '/api/familie/abmelden') {
      return json(antwort, 200, { ok: true }, { 'Set-Cookie': 'navia_sitzung=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
    }
  }

  // --- Demo-Steuerung (nur für die Vorführung, Server hört nur auf diesem Rechner) ---
  if (weg.startsWith('/api/demo/')) {
    if (methode === 'GET' && weg === '/api/demo/live') {
      sseStart(anfrage, antwort, 'demo');
      antwort.write(`event: status\ndata: ${JSON.stringify(oeffentlicherStatus())}\n\n`);
      return;
    }
    if (methode === 'POST' && weg === '/api/demo/offline') {
      const { an } = await leseJson(anfrage);
      netz.setzeOffline(an);
      statusVerteilen();
      if (!netz.istOffline()) notfallMelden(); // WLAN zurück: offenen Notfall sofort melden
      return json(antwort, 200, { offline: netz.istOffline() });
    }
    if (methode === 'POST' && weg === '/api/demo/erinnerung') { erinnere(); return json(antwort, 200, { ok: true }); }
    if (methode === 'POST' && weg === '/api/demo/vorspulen') {
      zeitVersatzMinuten += 30;
      await tablettePruefen();
      return json(antwort, 200, { versatz: zeitVersatzMinuten });
    }
    if (methode === 'POST' && weg === '/api/demo/neu') {
      zeitVersatzMinuten = 0; verlauf = []; letztesGeredetEreignis = 0;
      speicher.zuruecksetzen();
      statusVerteilen();
      return json(antwort, 200, { ok: true });
    }
  }

  return json(antwort, 404, { fehler: 'Unknown' });
}

const server = http.createServer(async (anfrage, antwort) => {
  sicherheitsKoepfe(antwort);
  try {
    await route(anfrage, antwort);
  } catch (fehler) {
    console.error('Fehler:', fehler.message);
    if (!antwort.headersSent) json(antwort, 500, { fehler: 'Internal error' });
  }
});

server.listen(S.port, S.host, async () => {
  const d = S.dienste();
  const ja = (b) => (b ? 'ok' : '-');
  const ollama = await absicht.pruefeOllama();
  if (clickhouse.eingerichtet()) clickhouse.vorbereiten().catch((f) => console.log('ClickHouse:', f.message));
  console.log('');
  console.log('  Navia läuft:  http://localhost:' + S.port + '/demo');
  console.log('');
  console.log('  Schlüsseldatei gefunden: ' + (S.envGefunden ? 'ja' : 'NEIN (schluessel-vorlage.txt als schluessel.txt kopieren)'));
  console.log(`  Gemini ${ja(d.gemini)} | Gradium ${ja(d.gradium)} | Tavily ${ja(d.tavily)} | Vonage SMS/2FA ${ja(d.vonage)} | Vonage Anruf ${ja(vonage.anrufEingerichtet())} | ClickHouse ${ja(d.clickhouse)} | Anna-Telefon ${ja(d.familieTelefon)}`);
  console.log(`  Sicherheitsmodell: ${ollama.laeuft ? (ollama.modellDa ? S.ollamaModell + ' läuft lokal' : S.ollamaModell + ' fehlt in Ollama, Regeln aktiv') : 'Ollama läuft nicht, Regeln aktiv'}`);
  console.log('');
});
