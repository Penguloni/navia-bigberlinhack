// Navia Server
// Start: node server.js   (oder Doppelklick auf start.bat)
//
// Seiten:
//   /        Demo: Gerät und Familien-App nebeneinander
//   /navia   das Gerät bei Ingrid (Sprachbegleiter)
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
const speicher = require('./lib/speicher');

const S = einstellungen;
const OEFFENTLICH = path.join(__dirname, 'public');

// ---------------------------------------------------------------
// Live-Updates (Server-Sent Events) an Gerät und Familien-App
// ---------------------------------------------------------------
const zuhoerer = { geraet: new Set(), familie: new Set(), demo: new Set() };

function sende(gruppe, typ, daten) {
  const nachricht = `event: ${typ}\ndata: ${JSON.stringify(daten)}\n\n`;
  for (const antwort of zuhoerer[gruppe]) antwort.write(nachricht);
}

// Familie und Demo bekommen nur den Status (Labels), nie Gesprächsinhalte.
// Ohne Internet kommt bei Anna nichts an: sie sieht den letzten Stand von vor dem Ausfall.
let familienStand = null;

function familienStatus() {
  if (netz.istOffline() && familienStand) return familienStand;
  familienStand = oeffentlicherStatus();
  return familienStand;
}

function statusVerteilen() {
  sende('demo', 'status', oeffentlicherStatus());
  if (netz.istOffline()) return; // Status verlässt die Wohnung erst, wenn das Netz zurück ist
  sende('familie', 'status', familienStatus());
}

function oeffentlicherStatus() {
  const st = speicher.holeStatus();
  const profil = speicher.holeProfil();
  let ampel = 'gut';
  if (st.medikament.zustand !== 'genommen' && st.medikament.familieInformiert) ampel = 'medikament';
  if (st.notfall) ampel = 'notfall';
  return {
    ampel,
    senior: S.seniorName,
    navia: S.naviaName,
    familie: S.familieName,
    medikament: { name: profil.medikament, uhrzeit: profil.medikamentUhrzeit, ...st.medikament },
    zuletztGesprochen: st.zuletztGesprochen,
    notfall: st.notfall,
    anstoss: st.anstoss,
    ereignisse: st.ereignisse.slice(-12).reverse(),
    offline: netz.istOffline(),
  };
}

// ---------------------------------------------------------------
// Gespräch: Verlauf nur im Arbeitsspeicher, nach 30 Minuten Stille vergessen
// ---------------------------------------------------------------
let verlauf = [];
let letzteAktivitaet = 0;

function merke(role, text) {
  if (Date.now() - letzteAktivitaet > 30 * 60 * 1000) verlauf = [];
  letzteAktivitaet = Date.now();
  verlauf.push({ role, text });
  verlauf = verlauf.slice(-12);
}

// Feste Sätze, die auch ohne Internet funktionieren
function satz(art) {
  const n = S.seniorName;
  const f = S.familieName;
  const p = speicher.holeProfil();
  const saetze = {
    notfallOnline: `${n}, ich habe ${f} sofort Bescheid gegeben. Bleib ruhig, ich bin bei dir. Kannst du mir sagen, wo es weh tut?`,
    notfallOffline: `${n}, ich habe verstanden, dass du Hilfe brauchst. Das Internet ist gerade weg, ich sage ${f} Bescheid, sobald es wieder da ist. Wenn du kannst, drück den roten Knopf an deinem Hausnotruf.`,
    notfallVersuch: `${n}, ich versuche gerade, ${f} zu erreichen. Bleib ruhig, ich bin bei dir. Wenn du kannst, drück den roten Knopf an deinem Hausnotruf.`,
    genommen: `Prima, ${n}. Ich habe es für ${f} abgehakt.`,
    offen: `In Ordnung. Ich frage dich in einer halben Stunde nochmal nach deiner ${p.medikament}.`,
    offlinePlaudern: `Mein Internet ist gerade weg, ${n}, aber ich höre dir weiter zu. Erzähl ruhig weiter.`,
    fehler: `Entschuldige, ${n}, ich hatte gerade einen Aussetzer. Sagst du es bitte nochmal?`,
  };
  return saetze[art];
}

// ---------------------------------------------------------------
// Notfall: Familie benachrichtigen (SMS über Vonage). Ohne Netz: später nachholen.
// ---------------------------------------------------------------
async function notfallMelden() {
  const st = speicher.holeStatus();
  if (!st.notfall || st.notfall.gemeldet) return true;
  if (!S.familieTelefon) {
    console.log('Notfall: FAMILIE_TELEFON fehlt in .env, SMS nicht möglich');
    return false;
  }
  try {
    await vonage.sendeSms(S.familieTelefon,
      `Navia: ${S.seniorName} braucht vielleicht Hilfe. Navia hat gerade einen Notfall erkannt. Bitte ruf sie sofort an.`);
    speicher.aendereStatus((s) => { s.notfall.gemeldet = true; s.notfall.gemeldetUm = new Date().toISOString(); });
    speicher.ereignis('familie_benachrichtigt', `SMS an ${S.familieName} gesendet`);
    statusVerteilen();
    return true;
  } catch (fehler) {
    console.log('Notfall-SMS noch nicht gesendet:', fehler.message);
    return false;
  }
}

// Alle 15 Sekunden: offenen Notfall erneut melden (z.B. wenn das WLAN zurück ist)
setInterval(() => { notfallMelden(); }, 15000);

// ---------------------------------------------------------------
// Medikament: erinnern, nach 30 Minuten nachfragen, nach 60 Minuten Familie informieren
// ---------------------------------------------------------------
let zeitVersatzMinuten = 0; // für die Demo: "60 Minuten vorspulen"

// Minuten seit der fälligen Uhrzeit (deutsche Zeit)
function minutenSeitFaellig() {
  const p = speicher.holeProfil();
  const [h, m] = p.medikamentUhrzeit.split(':').map(Number);
  const berlin = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Berlin' }));
  return berlin.getHours() * 60 + berlin.getMinutes() - (h * 60 + m);
}

// Minuten seit der ersten Erinnerung (plus "vorgespult" in der Demo)
function minutenSeitErinnerung() {
  const st = speicher.holeStatus();
  if (!st.medikament.ersteErinnerung) return 0;
  return (Date.now() - new Date(st.medikament.ersteErinnerung).getTime()) / 60000 + zeitVersatzMinuten;
}

function erinnere() {
  const p = speicher.holeProfil();
  const text = `${S.seniorName}, hast du deine ${p.medikament} schon genommen?`;
  speicher.aendereStatus((s) => {
    s.medikament.erinnert += 1;
    if (!s.medikament.ersteErinnerung) s.medikament.ersteErinnerung = new Date().toISOString();
  });
  speicher.ereignis('erinnerung', `Erinnerung an ${p.medikament}`);
  sende('geraet', 'sagen', { text, grund: 'erinnerung' });
  statusVerteilen();
}

async function medikamentPruefen() {
  const st = speicher.holeStatus();
  if (st.medikament.zustand === 'genommen') return;
  // Erste Erinnerung, wenn die Uhrzeit gerade erreicht ist (oder per Demo-Knopf)
  if (st.medikament.erinnert === 0) {
    const m = minutenSeitFaellig();
    if (m >= 0 && m < 10) erinnere();
    return;
  }
  const minuten = minutenSeitErinnerung();
  if (minuten >= 30 && st.medikament.erinnert === 1) return erinnere();
  if (minuten >= 60 && !st.medikament.familieInformiert) {
    speicher.aendereStatus((s) => { s.medikament.familieInformiert = true; });
    speicher.ereignis('medikament_offen', `${S.familieName} informiert: Medikament noch offen`);
    statusVerteilen();
    if (S.familieTelefon && vonage.eingerichtet()) {
      vonage.sendeSms(S.familieTelefon, `Navia: ${S.seniorName} hat ihre ${speicher.holeProfil().medikament} heute noch nicht bestätigt.`)
        .catch((f) => console.log('SMS Medikament:', f.message));
    }
  }
}
setInterval(() => { medikamentPruefen(); }, 30000);

// ---------------------------------------------------------------
// Der Kern: Ingrid hat etwas gesagt
// ---------------------------------------------------------------
async function verarbeiteSatz(text) {
  const erkannt = await absicht.erkenneAbsicht(text); // lokal, ohne Internet
  speicher.aendereStatus((s) => { s.zuletztGesprochen = new Date().toISOString(); });
  sende('demo', 'absicht', { label: erkannt.label, quelle: erkannt.quelle, ms: erkannt.ms }); // nur das Label

  let antwort;
  let herkunft = 'fest';

  if (erkannt.label === 'NOTFALL') {
    speicher.aendereStatus((s) => { s.notfall = { zeit: new Date().toISOString(), gemeldet: false }; });
    speicher.ereignis('notfall', 'Notfall erkannt');
    statusVerteilen();
    const gemeldet = await notfallMelden();
    // Ehrlich bleiben: nur "Bescheid gegeben" sagen, wenn die SMS wirklich raus ist
    antwort = gemeldet ? satz('notfallOnline') : netz.istOffline() ? satz('notfallOffline') : satz('notfallVersuch');
  } else if (erkannt.label === 'MEDIKAMENT_GENOMMEN') {
    speicher.aendereStatus((s) => { s.medikament.zustand = 'genommen'; s.medikament.zeit = new Date().toISOString(); });
    speicher.ereignis('medikament_genommen', `${speicher.holeProfil().medikament} genommen`);
    statusVerteilen();
    antwort = satz('genommen');
  } else if (erkannt.label === 'MEDIKAMENT_OFFEN') {
    speicher.aendereStatus((s) => { if (s.medikament.zustand !== 'genommen') s.medikament.zustand = 'spaeter'; });
    statusVerteilen();
    antwort = satz('offen');
  } else {
    // Normales Gespräch: Gemini in der Cloud
    try {
      const ergebnis = await gemini.antworte({ verlauf, text, profil: speicher.holeProfil(), status: speicher.holeStatus() });
      antwort = ergebnis.text;
      herkunft = 'gemini';
      // Anstoß der Familie gilt als benutzt
      speicher.aendereStatus((s) => { if (s.anstoss) s.anstoss.benutzt = true; });
    } catch (fehler) {
      console.log('Gemini:', fehler.message);
      antwort = fehler.offline ? satz('offlinePlaudern') : satz('fehler');
    }
    statusVerteilen();
  }

  merke('user', text);
  merke('model', antwort);
  return { antwort, absicht: erkannt.label, quelle: erkannt.quelle, herkunft };
}

// ---------------------------------------------------------------
// Login der Familie: SMS-Code über Vonage Verify (2FA)
// ---------------------------------------------------------------
const sitzungen = new Map(); // token -> ablauf
const loginVersuche = []; // Zeitstempel, gegen Missbrauch (SMS-Pumping)
let offeneAnfrage = null; // { id, ablauf, fehlversuche }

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

// Telefonnummer verdecken: 49176*****678
function verdeckt(nummer) {
  const n = vonage.normalisiereNummer(nummer);
  return n.length > 6 ? n.slice(0, 5) + '•••••' + n.slice(-3) : '•••';
}

// ---------------------------------------------------------------
// HTTP-Hilfen
// ---------------------------------------------------------------
const TYPEN = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json',
};

function sicherheitsKoepfe(antwort) {
  antwort.setHeader('X-Content-Type-Options', 'nosniff');
  antwort.setHeader('Referrer-Policy', 'no-referrer');
  antwort.setHeader('X-Frame-Options', 'SAMEORIGIN');
  antwort.setHeader('Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'self'");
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
    if (fehler) { antwort.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return antwort.end('Nicht gefunden'); }
    antwort.writeHead(200, { 'Content-Type': TYPEN[path.extname(ziel)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    antwort.end(inhalt);
  });
}

// Nur Anfragen von unserer eigenen Seite annehmen (Schutz vor CSRF)
function gleicheHerkunft(anfrage) {
  const herkunft = anfrage.headers.origin;
  if (!herkunft) return true; // z.B. curl oder gleiche Seite ohne Origin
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
  if (methode === 'GET' && weg === '/') return dateiSenden(antwort, 'index.html');
  if (methode === 'GET' && weg === '/navia') return dateiSenden(antwort, 'navia.html');
  if (methode === 'GET' && weg === '/app') return dateiSenden(antwort, 'app.html');
  if (methode === 'GET' && !weg.startsWith('/api/')) return dateiSenden(antwort, weg.slice(1));

  if (methode === 'POST' && !gleicheHerkunft(anfrage)) return json(antwort, 403, { fehler: 'Fremde Herkunft' });

  // --- Status für alle (welche Dienste laufen) ---
  if (methode === 'GET' && weg === '/api/status') {
    const ollama = await absicht.pruefeOllama();
    return json(antwort, 200, {
      dienste: S.dienste(), ollama: { laeuft: ollama.laeuft, modellDa: ollama.modellDa, modell: S.ollamaModell },
      offline: netz.istOffline(), senior: S.seniorName, navia: S.naviaName, familie: S.familieName,
      demoLogin: S.demoLoginErlaubt && !vonage.eingerichtet(),
    });
  }

  // --- Gerät ---
  if (methode === 'GET' && weg === '/api/geraet/live') return sseStart(anfrage, antwort, 'geraet');

  if (methode === 'POST' && weg === '/api/geraet/hoeren') {
    // WAV-Aufnahme vom Mikrofon -> Text (Gradium)
    try {
      const wav = await lesen(anfrage, 3 * 1024 * 1024);
      const text = await gradium.hoeren(wav);
      return json(antwort, 200, { text });
    } catch (fehler) {
      return json(antwort, fehler.offline ? 503 : 502, { fehler: fehler.offline ? 'offline' : 'Spracherkennung fehlgeschlagen' });
    }
  }

  if (methode === 'POST' && weg === '/api/geraet/sagen') {
    const { text } = await leseJson(anfrage);
    const satzText = String(text || '').trim().slice(0, 500);
    if (!satzText) return json(antwort, 400, { fehler: 'Kein Text' });
    const ergebnis = await verarbeiteSatz(satzText);
    return json(antwort, 200, ergebnis);
  }

  if (methode === 'POST' && weg === '/api/geraet/stimme') {
    // Text -> Sprache (Gradium). 204 = Gerät nimmt die eingebaute Browser-Stimme.
    const { text } = await leseJson(anfrage);
    try {
      const wav = await gradium.sprechen(String(text || '').slice(0, 600));
      antwort.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' });
      return antwort.end(wav);
    } catch (fehler) {
      if (!fehler.offline) console.log('Gradium TTS:', fehler.message);
      antwort.writeHead(204);
      return antwort.end();
    }
  }

  // --- Familien-App: Login mit SMS-Code ---
  if (methode === 'POST' && weg === '/api/login/start') {
    const { telefon } = await leseJson(anfrage);
    if (!S.familieTelefon) return json(antwort, 400, { fehler: 'FAMILIE_TELEFON ist in .env nicht gesetzt' });
    // Nur die hinterlegte Familiennummer darf einen Code bekommen
    if (vonage.normalisiereNummer(telefon) !== vonage.normalisiereNummer(S.familieTelefon)) {
      return json(antwort, 403, { fehler: 'Diese Nummer ist nicht für Navia freigeschaltet' });
    }
    const jetzt = Date.now();
    while (loginVersuche.length && loginVersuche[0] < jetzt - 10 * 60000) loginVersuche.shift();
    if (loginVersuche.length >= 3) return json(antwort, 429, { fehler: 'Zu viele Versuche. Bitte in 10 Minuten nochmal.' });
    loginVersuche.push(jetzt);
    try {
      const id = await vonage.starteVerifizierung(S.familieTelefon);
      offeneAnfrage = { id, ablauf: jetzt + 5 * 60000, fehlversuche: 0 };
      return json(antwort, 200, { ok: true, an: verdeckt(S.familieTelefon) });
    } catch (fehler) {
      console.log('Login:', fehler.message);
      return json(antwort, 502, { fehler: 'SMS konnte nicht gesendet werden' });
    }
  }

  if (methode === 'POST' && weg === '/api/login/pruefen') {
    const { code } = await leseJson(anfrage);
    if (!offeneAnfrage || offeneAnfrage.ablauf < Date.now()) return json(antwort, 400, { fehler: 'Code abgelaufen. Bitte neu anfordern.' });
    if (!/^\d{4,10}$/.test(String(code || '').trim())) return json(antwort, 400, { fehler: 'Bitte nur die Ziffern eingeben' });
    try {
      const richtig = await vonage.pruefeCode(offeneAnfrage.id, code);
      if (!richtig) {
        offeneAnfrage.fehlversuche += 1;
        if (offeneAnfrage.fehlversuche >= 3) offeneAnfrage = null;
        return json(antwort, 401, { fehler: 'Der Code stimmt nicht' });
      }
      offeneAnfrage = null;
      return json(antwort, 200, { ok: true }, { 'Set-Cookie': sitzungsKeks(neueSitzung()) });
    } catch (fehler) {
      console.log('Login prüfen:', fehler.message);
      return json(antwort, 502, { fehler: 'Prüfung gerade nicht möglich' });
    }
  }

  if (methode === 'POST' && weg === '/api/login/demo') {
    // Nur wenn ausdrücklich erlaubt UND Vonage nicht eingerichtet ist
    if (!S.demoLoginErlaubt || vonage.eingerichtet()) return json(antwort, 403, { fehler: 'Nicht erlaubt' });
    return json(antwort, 200, { ok: true }, { 'Set-Cookie': sitzungsKeks(neueSitzung()) });
  }

  if (methode === 'GET' && weg === '/api/login/ich') return json(antwort, 200, { angemeldet: hatSitzung(anfrage) });

  // --- Ab hier nur mit Login ---
  if (weg.startsWith('/api/familie/')) {
    if (!hatSitzung(anfrage)) return json(antwort, 401, { fehler: 'Bitte anmelden' });

    if (methode === 'GET' && weg === '/api/familie/status') return json(antwort, 200, familienStatus());
    if (methode === 'GET' && weg === '/api/familie/live') {
      sseStart(anfrage, antwort, 'familie');
      antwort.write(`event: status\ndata: ${JSON.stringify(familienStatus())}\n\n`);
      return;
    }
    if (methode === 'GET' && weg === '/api/familie/profil') return json(antwort, 200, speicher.holeProfil());
    if (methode === 'POST' && weg === '/api/familie/profil') return json(antwort, 200, speicher.speichereProfil(await leseJson(anfrage)));
    if (methode === 'POST' && weg === '/api/familie/anstoss') {
      const { text } = await leseJson(anfrage);
      const t = String(text || '').trim().slice(0, 200);
      speicher.aendereStatus((s) => { s.anstoss = t ? { text: t, zeit: new Date().toISOString(), benutzt: false } : null; });
      statusVerteilen();
      return json(antwort, 200, { ok: true });
    }
    if (methode === 'POST' && weg === '/api/familie/notfall-erledigt') {
      speicher.aendereStatus((s) => { s.notfall = null; });
      speicher.ereignis('notfall_erledigt', `${S.familieName} hat den Notfall erledigt`);
      statusVerteilen();
      return json(antwort, 200, { ok: true });
    }
    if (methode === 'POST' && weg === '/api/familie/abmelden') {
      return json(antwort, 200, { ok: true }, { 'Set-Cookie': 'navia_sitzung=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
    }
  }

  // --- Demo-Steuerung (nur für die Vorführung) ---
  if (weg.startsWith('/api/demo/')) {
    if (methode === 'GET' && weg === '/api/demo/live') {
      sseStart(anfrage, antwort, 'demo');
      antwort.write(`event: status\ndata: ${JSON.stringify(oeffentlicherStatus())}\n\n`);
      return;
    }
    if (methode === 'POST' && weg === '/api/demo/offline') {
      const { an } = await leseJson(anfrage);
      netz.setzeOffline(an);
      sende('geraet', 'netz', { offline: netz.istOffline() });
      statusVerteilen();
      if (!netz.istOffline()) notfallMelden(); // WLAN zurück: offenen Notfall sofort melden
      return json(antwort, 200, { offline: netz.istOffline() });
    }
    if (methode === 'POST' && weg === '/api/demo/erinnerung') { erinnere(); return json(antwort, 200, { ok: true }); }
    if (methode === 'POST' && weg === '/api/demo/vorspulen') {
      zeitVersatzMinuten += 30;
      await medikamentPruefen();
      return json(antwort, 200, { versatz: zeitVersatzMinuten });
    }
    if (methode === 'POST' && weg === '/api/demo/neu') {
      zeitVersatzMinuten = 0; verlauf = [];
      speicher.zuruecksetzen();
      statusVerteilen();
      return json(antwort, 200, { ok: true });
    }
  }

  return json(antwort, 404, { fehler: 'Unbekannt' });
}

const server = http.createServer(async (anfrage, antwort) => {
  sicherheitsKoepfe(antwort);
  try {
    await route(anfrage, antwort);
  } catch (fehler) {
    console.error('Fehler:', fehler.message);
    if (!antwort.headersSent) json(antwort, 500, { fehler: 'Interner Fehler' });
  }
});

server.listen(S.port, S.host, async () => {
  const d = S.dienste();
  const ja = (b) => (b ? 'ok' : 'fehlt');
  const ollama = await absicht.pruefeOllama();
  console.log('');
  console.log('  Navia läuft:  http://localhost:' + S.port);
  console.log('');
  console.log('  Schlüsseldatei gefunden: ' + (S.envGefunden ? 'ja' : 'NEIN (bitte schluessel-vorlage.txt als schluessel.txt kopieren)'));
  console.log(`  Gemini ${ja(d.gemini)} | Gradium ${ja(d.gradium)} | Tavily ${ja(d.tavily)} | Vonage ${ja(d.vonage)} | Familien-Telefon ${ja(d.familieTelefon)}`);
  console.log(`  Lokales Modell (Ollama): ${ollama.laeuft ? (ollama.modellDa ? S.ollamaModell + ' ok' : S.ollamaModell + ' fehlt, Stichwortliste aktiv') : 'Ollama läuft nicht, Stichwortliste aktiv'}`);
  console.log('');
});
