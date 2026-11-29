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
const os = require('os');

const einstellungen = require('./lib/einstellungen');
const netz = require('./lib/netz');
const absicht = require('./lib/absicht');
const gemini = require('./lib/gemini');
const gradium = require('./lib/gradium');
const aicoustics = require('./lib/aicoustics');
const lautheit = require('./lib/lautheit');
const vonage = require('./lib/vonage');
const clickhouse = require('./lib/clickhouse');
const speicher = require('./lib/speicher');
const sprache = require('./lib/sprache');

const S = einstellungen;
const OEFFENTLICH = path.join(__dirname, 'public');

// Das Medikament, um das es gerade geht (an das Navia erinnert hat), sonst das erste in der Liste
function aktivesMedikament() {
  const liste = speicher.holeProfil().medizin || [];
  const id = speicher.holeStatus().medikament.id;
  return liste.find((m) => m.id === id) || liste[0] || { id: 'm1', name: 'Tablette', nameEn: 'medicine', uhrzeit: '18:00' };
}

// Platzhalter für die festen Sätze
function namen() {
  const p = speicher.holeProfil();
  const med = aktivesMedikament();
  return {
    senior: S.seniorName,
    familie: p.notfallName || S.familieName, // wen Navia im Notfall anruft
    navia: p.naviaName || S.naviaName,
    medikamentDe: med.name,
    medikamentEn: med.nameEn || med.name,
  };
}

// Version für die Service-Seite: aktueller Git-Stand, falls vorhanden
function version() {
  try {
    // Nur feste Pfade lesen: welcher Zweig, entscheidet eine feste Liste, nie der Dateiinhalt
    const kopf = fs.readFileSync(path.join(__dirname, '.git', 'HEAD'), 'utf8').trim();
    const ZWEIGE = { 'ref: refs/heads/main': ['refs', 'heads', 'main'], 'ref: refs/heads/master': ['refs', 'heads', 'master'] };
    if (/^[0-9a-f]{40}$/.test(kopf)) return kopf.slice(0, 7);
    if (!ZWEIGE[kopf]) return 'lokal';
    const hash = fs.readFileSync(path.join(__dirname, '.git', ...ZWEIGE[kopf]), 'utf8').trim();
    return /^[0-9a-f]{40}$/.test(hash) ? hash.slice(0, 7) : 'lokal';
  } catch {
    return 'lokal';
  }
}
const VERSION = version();
const GESTARTET = new Date().toISOString();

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
    medikament: { ...st.medikament, name: aktivesMedikament().name, nameEn: aktivesMedikament().nameEn, uhrzeit: aktivesMedikament().uhrzeit },
    medizin: (profil.medizin || []).map((m) => ({ ...m, heute: st.medizinHeute?.[m.id] || null, aktiv: st.medikament.id === m.id ? st.medikament.zustand : null })),
    zuletztGesprochen: st.zuletztGesprochen,
    notfall: st.notfall,
    idee: speicher.ideeHeute(),
    ideen: speicher.alleIdeen(), // weitere Gesprächsthemen aus dem Profil
    ereignisse: st.ereignisse.slice(-12).reverse(), // nur Labels, nie Gesprächsinhalte
    geraet: { farbe: profil.farbe, raum: profil.raum, modell: profil.modell, name: profil.naviaName || S.naviaName }, // welche Navia bei Ingrid steht
    praesenz, // spricht Ingrid gerade mit Navia? (nur der Zustand, nie der Inhalt)
    offline: netz.istOffline(),
  };
}

// Live-Anwesenheit: Gerät meldet hoert/denkt/spricht/ruhe. Die Familie sieht nur, DASS geredet wird.
let praesenz = { zustand: 'ruhe', seit: null };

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
const liveSitzungen = new Map(); // id -> laufende Live-Erkennung bei Gradium
const tonSitzungen = new Map(); // id -> Stimme als Strom (Gradium), wartet aufs Abholen durch das Gerät

// Eigene Stimme aus der Stimmen-Probe (/stimmen): bleibt auch nach "Demo neu" erhalten
const STIMME_DATEI = path.join(__dirname, S.datenOrdner, 'stimme-wahl.json');
let stimmeEigen = {};
try { stimmeEigen = JSON.parse(fs.readFileSync(STIMME_DATEI, 'utf8')) || {}; } catch { stimmeEigen = {}; }
function stimmeFuerGeraet(lang) {
  return stimmeEigen[lang] ? { [lang]: stimmeEigen[lang] } : speicher.holeProfil().stimme;
}

// Stimme als Strom schon öffnen (dauert ein paar hundert Millisekunden), Text kommt später
function oeffneStimme(lang, probeStimme = null) {
  // Kein Gradium-Guthaben: gar nicht erst versuchen (das Gerät nimmt dann sofort die Browser-Stimme)
  if (!S.gradiumSchluessel || netz.istOffline() || gradium.guthabenLeer() || typeof WebSocket === 'undefined') return null;
  const stil = probeStimme ? { [lang]: probeStimme } : stimmeFuerGeraet(lang);
  try { return gradium.starteStimme(lang, stil, tempoVersatz); } catch { return null; }
}
// ---------------------------------------------------------------
// Feste Sätze vorab in Navias Stimme erzeugen und im Speicher halten.
// Vorteil 1: kommen sofort (kein Warten auf Gradium). Vorteil 2: Auch ohne Internet spricht
// Navia mit ihrer echten Stimme ("Ich habe verstanden, dass du Hilfe brauchst ..."), nicht mit der Computerstimme.
// ---------------------------------------------------------------
const tonCache = new Map(); // "sprache|stimme|text" -> Ton (PCM 48 kHz, 16 Bit)
// Der Vorrat liegt auch auf der Platte (daten/tonvorrat): nach einem Neustart ist Navias Stimme sofort wieder da,
// auch ohne Internet oder wenn das Gradium-Guthaben gerade leer ist.
const TONVORRAT = path.join(S.wurzel, 'daten', 'tonvorrat');
function vorratDatei(schluessel) { return path.join(TONVORRAT, crypto.createHash('sha1').update(schluessel).digest('hex') + '.pcm'); }
function ausVorrat(schluessel) { try { return fs.readFileSync(vorratDatei(schluessel)); } catch { return null; } }
function inVorrat(schluessel, ton) { try { fs.mkdirSync(TONVORRAT, { recursive: true }); fs.writeFileSync(vorratDatei(schluessel), ton); } catch { /* egal */ } }
const FESTE_SAETZE = ['moment', 'rueckfrage', 'rueckfrageNochmal', 'entwarnung', 'notfallAnruf', 'notfallVersuch', 'notfallOffline', 'genommen', 'nochNicht', 'erinnerung', 'nachfrage', 'offlinePlaudern', 'fehler', 'hallo'];
function cacheSchluessel(lang, text) {
  return `${lang}|${gradium.stimmeFuer(lang, stimmeFuerGeraet(lang))}|${String(text).trim()}`;
}
// Eine Sitzung mit dem Interface der Strom-Stimme, die einfach den fertigen Ton abspielt
function cacheSitzung(ton) {
  let abgebrochen = false;
  return {
    rate: 48000,
    sprich() {},
    hoerZu(beiStueck, beiEnde) {
      for (let i = 0; i < ton.length && !abgebrochen; i += 48000) beiStueck(ton.subarray(i, Math.min(ton.length, i + 48000)));
      beiEnde(null);
    },
    abbrechen() { abgebrochen = true; },
    fertig: () => true,
  };
}
function tonAusCache(lang, text) {
  const ton = tonCache.get(cacheSchluessel(lang, text));
  return ton ? cacheSitzung(ton) : null;
}
function erzeugeTon(lang, text) {
  return new Promise((fertig, fehler) => {
    const sitzung = oeffneStimme(lang);
    if (!sitzung) return fehler(new Error('keine Stimme'));
    const teile = [];
    sitzung.hoerZu((t) => teile.push(t), (f) => (f ? fehler(f) : fertig(Buffer.concat(teile))));
    sitzung.sprich(text);
  });
}
async function fuelleTonCache() {
  if (!S.gradiumSchluessel) return 0;
  let neu = 0;
  // Nur Englisch vorab (die Demo läuft auf Englisch): spart Gradium-Credits. Deutsch wird live erzeugt.
  const sprachen = (process.env.TONVORRAT_SPRACHEN || 'en').split(',').map((x) => x.trim()).filter((x) => x === 'en' || x === 'de');
  for (const lang of sprachen) {
    for (const text of FESTE_SAETZE.flatMap((name) => sprache.alleFassungen(name, lang, namen()))) {
      const schluessel = cacheSchluessel(lang, text);
      if (tonCache.has(schluessel)) continue;
      const gespeichert = ausVorrat(schluessel);
      if (gespeichert) { tonCache.set(schluessel, gespeichert); neu++; continue; }
      if (netz.istOffline() || gradium.guthabenLeer()) continue; // ohne Netz oder Guthaben: nur, was schon auf der Platte liegt
      // Gradium erlaubt nur 2 Stimmen gleichzeitig: bei Fehler kurz warten und einmal neu versuchen, sonst eben live
      for (let versuch = 0; versuch < 2 && !gradium.guthabenLeer(); versuch++) {
        try {
          const ton = await erzeugeTon(lang, text);
          tonCache.set(schluessel, ton);
          inVorrat(schluessel, ton);
          neu++;
          break;
        } catch { await new Promise((r) => setTimeout(r, 1500)); }
      }
    }
  }
  return neu;
}

// Alle 10 Minuten nachfüllen, was noch fehlt (z.B. nachdem das Gradium-Guthaben wieder aufgeladen wurde).
// Kostet nichts, wenn schon alles im Vorrat ist.
setInterval(() => { if (!gradium.guthabenLeer()) fuelleTonCache().catch(() => {}); }, 10 * 60 * 1000);

function merkeTon(sitzung) {
  const id = crypto.randomBytes(8).toString('hex');
  tonSitzungen.set(id, sitzung);
  // Holt das Gerät den Ton nicht ab (z.B. Browser-Stimme), nach 30 Sekunden wegräumen
  setTimeout(() => { const t = tonSitzungen.get(id); if (t) { t.abbrechen(); tonSitzungen.delete(id); } }, 30000);
  return id;
}
let letzteAktivitaet = 0;
let letzteGuthabenMeldung = 0;
let letztesGeredetEreignis = 0;

// Sprechtempo auf Wunsch: "Kannst du langsamer reden?" macht Navia wirklich langsamer.
// Fest begrenzt (höchstens 2 Stufen langsamer, eine halbe schneller), damit sich das Gerät nicht verstellen lässt.
let tempoVersatz = 0;
function tempoWunsch(text) {
  if (/langsamer|nicht so schnell|zu schnell|slower|too fast/i.test(text)) tempoVersatz = Math.min(2, tempoVersatz + 1);
  else if (/schneller|zu langsam|faster|too slow/i.test(text)) tempoVersatz = Math.max(-0.5, tempoVersatz - 0.5);
}

function merke(role, text) {
  if (Date.now() - letzteAktivitaet > 30 * 60 * 1000) { verlauf = []; tempoVersatz = 0; }
  letzteAktivitaet = Date.now();
  verlauf.push({ role, text });
  verlauf = verlauf.slice(-12);
}

// ---------------------------------------------------------------
// Notfall: Anna anrufen (Vonage Voice) und per SMS informieren. Ohne Netz: später nachholen.
// ---------------------------------------------------------------
let meldungLaeuft = false;

// Demo-Anruf: Ohne Vonage-Nummer klingelt Annas Familien-App (sichtbar auf der Bühne).
// Nur, wenn die App gerade offen ist; sonst zählt es nicht als Anruf.
function demoAnruf(text, lang, grund) {
  if (!S.demoAnruf || zuhoerer.familie.size === 0) return false;
  sende('familie', 'anruf', { text, sprache: lang, grund });
  return true;
}

async function notfallMelden() {
  const st = speicher.holeStatus();
  if (!st.notfall) return false;
  if (st.notfall.gemeldet) return true;
  if (netz.istOffline() || meldungLaeuft) return false;
  const telefon = speicher.holeProfil().notfallTelefon || S.familieTelefon; // Notfallkontakt aus der App, sonst Anna
  if (!telefon && !(S.demoAnruf && zuhoerer.familie.size)) {
    console.log('Notfall: kein Notfallkontakt (App) und kein ANNA_TELEFON in schluessel.txt, kein Anruf möglich');
    return false;
  }
  meldungLaeuft = true;
  const n = namen();
  const lang = st.notfall.sprache || letzteSprache;
  const wege = [];
  try {
    if (vonage.anrufEingerichtet() && telefon) {
      try {
        await vonage.rufeAn(telefon, sprache.satz('anrufAnsage', lang, n), lang);
        wege.push('anruf');
      } catch (f) { console.log('Notruf-Anruf gescheitert:', f.message); }
    }
    // Kein echter Anruf möglich oder gescheitert: dann klingelt wenigstens Annas App
    if (!wege.includes('anruf') && demoAnruf(sprache.satz('anrufAnsage', lang, n), lang, 'notfall')) {
      wege.push('anruf');
    }
    if (telefon && vonage.eingerichtet()) {
      try {
        await vonage.sendeSms(telefon, sprache.satz('smsNotfall', lang, n));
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

// ---------------------------------------------------------------
// Zweite Sicherung: Bevor Anna alarmiert wird, fragt Navia einmal nach ("Soll ich Anna anrufen?").
// Grund: Laute Gespräche im Raum oder ein heruntergefallenes Glas können sonst einen Fehlalarm auslösen.
// "Ja", eine Bitte um Hilfe oder ein weiterer Notfall-Satz -> Alarm. "Nein, alles gut" -> Entwarnung.
// Keine Antwort (sie kann vielleicht nicht sprechen) -> nach 15 Sekunden trotzdem Alarm.
// ---------------------------------------------------------------
const RUECKFRAGE_MS = 15000;
let rueckfrage = null; // { lang, versuche, wunsch, timer }
function beendeRueckfrage() {
  if (rueckfrage) clearTimeout(rueckfrage.timer);
  rueckfrage = null;
}
function rueckfrageUhr() {
  clearTimeout(rueckfrage.timer);
  rueckfrage.timer = setTimeout(async () => {
    if (!rueckfrage) return;
    const { lang } = rueckfrage;
    console.log('Rückfrage: keine Antwort, Alarm');
    const text = await notfallAusloesen(lang, 'keine Antwort');
    sende('geraet', 'sagen', { text, grund: 'notfall', sprache: lang });
  }, RUECKFRAGE_MS);
}
function starteRueckfrage(lang, wunsch) {
  beendeRueckfrage();
  rueckfrage = { lang, versuche: 0, wunsch, timer: null };
  rueckfrageUhr();
}
// Alarm auslösen (nach bestätigter Rückfrage oder ohne Antwort). Gibt den Satz zurück, den Navia sagt.
async function notfallAusloesen(lang, grund) {
  const wunsch = rueckfrage && rueckfrage.wunsch;
  beendeRueckfrage();
  const n = namen();
  speicher.aendereStatus((s) => { s.notfall = { zeit: new Date().toISOString(), gemeldet: false, sprache: lang }; });
  ereignis('notfall', grund || '');
  statusVerteilen();
  const gemeldet = await notfallMelden();
  const wege = (speicher.holeStatus().notfall && speicher.holeStatus().notfall.wege) || [];
  // Nur sagen, was wirklich passiert ist: Anruf, SMS oder (noch) gar nichts
  let text = netz.istOffline() ? sprache.satz('notfallOffline', lang, n)
    : gemeldet && wege.includes('anruf') ? sprache.satz('notfallAnruf', lang, n)
    : gemeldet ? sprache.satz('notfallSms', lang, n)
    : sprache.satz('notfallVersuch', lang, n);
  if (wunsch === 'notfall112') text += ' ' + sprache.satz('kein112', lang, n);
  return text;
}

// Ingrid bittet: "Ruf Anna an". Kein Notfall, aber Anna bekommt Bescheid (Anruf mit Ansage, sonst SMS).
// Höchstens alle 5 Minuten, damit niemand Anna mit Nachrichten überhäufen kann.
let letzterRueckruf = 0;
async function rueckrufBitten(lang) {
  if (netz.istOffline()) return false;
  if (Date.now() - letzterRueckruf < 5 * 60 * 1000) return true; // gerade erst Bescheid gegeben
  const telefon = speicher.holeProfil().notfallTelefon || S.familieTelefon;
  const n = namen();
  let weg = null;
  if (vonage.anrufEingerichtet()) {
    try { await vonage.rufeAn(telefon, sprache.satz('anrufRueckruf', lang, n), lang); weg = 'anruf'; } catch (f) { console.log('Rückruf-Anruf:', f.message); }
  } else if (demoAnruf(sprache.satz('anrufRueckruf', lang, n), lang, 'rueckruf')) {
    weg = 'anruf';
  }
  if (telefon && vonage.eingerichtet()) {
    // SMS zusätzlich (auch nach dem Demo-Anruf), damit Anna es sicher mitbekommt
    try { await vonage.sendeSms(telefon, sprache.satz('smsRueckruf', lang, n)); weg = weg || 'sms'; } catch (f) { console.log('Rückruf-SMS:', f.message); }
  }
  if (!weg) return false;
  letzterRueckruf = Date.now();
  ereignis(weg === 'anruf' ? 'anna_angerufen' : 'anna_sms', 'rueckruf');
  statusVerteilen();
  return true;
}

// Alle 15 Sekunden: offenen Notfall erneut melden (z.B. wenn das WLAN zurück ist)
setInterval(() => { notfallMelden(); }, 15000);

// ---------------------------------------------------------------
// Tablette: zur Uhrzeit erinnern, nach 30 Minuten nachfragen, nach 60 Minuten Anna informieren
// ---------------------------------------------------------------
let zeitVersatzMinuten = 0; // Demo: "+30 min"

function berlinMinuten() {
  const berlin = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Berlin' }));
  return berlin.getHours() * 60 + berlin.getMinutes();
}

function minutenSeitFaellig(med) {
  const [h, m] = med.uhrzeit.split(':').map(Number);
  return berlinMinuten() - (h * 60 + m);
}

function minutenSeitErinnerung() {
  const st = speicher.holeStatus();
  if (!st.medikament.ersteErinnerung) return 0;
  return (Date.now() - new Date(st.medikament.ersteErinnerung).getTime()) / 60000 + zeitVersatzMinuten;
}

// Ein Medikament wird "aktiv": ab jetzt geht es um dieses (Erinnerung, Nachfrage, Familie informieren)
function aktiviere(med) {
  speicher.aendereStatus((s) => {
    s.medikament = { id: med.id, zustand: 'offen', zeit: null, erinnert: 0, familieInformiert: false };
  });
  zeitVersatzMinuten = 0;
}

function erinnere(art = 'erinnerung', medId = null) {
  const liste = speicher.holeProfil().medizin || [];
  const st = speicher.holeStatus();
  // Bestimmtes Medikament (aus der App) oder das aktive; sonst das nächste fällige, das heute noch offen ist
  let med = medId ? liste.find((m) => m.id === medId) : liste.find((m) => m.id === st.medikament.id);
  if (!med || (art === 'erinnerung' && st.medizinHeute?.[med.id])) {
    med = liste.filter((m) => !st.medizinHeute?.[m.id]).sort((a, b) => Math.abs(minutenSeitFaellig(a)) - Math.abs(minutenSeitFaellig(b)))[0] || liste[0];
  }
  if (med && (speicher.holeStatus().medikament.id !== med.id || speicher.holeStatus().medikament.zustand === 'genommen')) aktiviere(med);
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
  const liste = speicher.holeProfil().medizin || [];
  // Läuft gerade eine Erinnerung? Dann nachfragen und nach 60 Minuten die Familie informieren
  if (st.medikament.id && st.medikament.erinnert > 0 && st.medikament.zustand !== 'genommen') {
    const minuten = minutenSeitErinnerung();
    if (minuten >= 30 && st.medikament.erinnert === 1) return erinnere('nachfrage');
    if (minuten >= 60 && !st.medikament.familieInformiert) {
      speicher.aendereStatus((s) => { s.medikament.familieInformiert = true; });
      ereignis('tablette_offen', '');
      statusVerteilen();
      const telefon = speicher.holeProfil().notfallTelefon || S.familieTelefon;
      if (telefon && vonage.eingerichtet() && !netz.istOffline()) {
        vonage.sendeSms(telefon, sprache.satz('smsTablette', letzteSprache, namen()))
          .catch((f) => console.log('SMS Tablette:', f.message));
      }
    }
    return;
  }
  // Sonst: ist ein Medikament gerade fällig (0 bis 10 Minuten) und heute noch offen?
  const faellig = liste.find((m) => !st.medizinHeute?.[m.id] && minutenSeitFaellig(m) >= 0 && minutenSeitFaellig(m) < 10 && !(st.medikament.id === m.id && st.medikament.erinnert > 0));
  if (faellig) { aktiviere(faellig); erinnere('erinnerung', faellig.id); }
}
setInterval(() => { tablettePruefen(); }, 30000);

// ---------------------------------------------------------------
// Eigene Erinnerungen ("Erinnere mich morgen um zehn an den Arzt").
// Gemini ruft dafür das Werkzeug "erinnerung" auf. Gespeichert wird nur auf dem Gerät (daten/termine.json),
// nie bei der Familie, und gelöscht, sobald Navia die Erinnerung gesagt hat.
// ---------------------------------------------------------------
const TERMINE_DATEI = path.join(S.wurzel, S.datenOrdner, 'termine.json'); // Oma-Test: eigener Ordner, nie die Daten des normalen Profils
function ladeTermine() { try { return JSON.parse(fs.readFileSync(TERMINE_DATEI, 'utf8')); } catch { return []; } }
function speichereTermine(liste) {
  try { fs.mkdirSync(path.dirname(TERMINE_DATEI), { recursive: true }); fs.writeFileSync(TERMINE_DATEI, JSON.stringify(liste, null, 1)); } catch { /* egal */ }
}
// Vorgemerkte Erinnerung: wird erst gespeichert, wenn Ingrid im nächsten Satz "ja" sagt (höchstens 2 Minuten)
let offeneErinnerung = null; // { zeit, text, sprache, bis, wannText }
function erinnerungVormerken({ zeit, text, sprache: lang }) {
  const pruefung = pruefeTermin({ zeit, text, sprache: lang });
  if (!pruefung.ok) return pruefung;
  offeneErinnerung = { zeit, text, sprache: lang, bis: Date.now() + 2 * 60000, wannText: pruefung.wann, neu: true };
  return { ok: true, wartetAufJa: true, wann: pruefung.wann, hinweis: 'Not saved yet. The device asks her to confirm with yes.' };
}
function pruefeTermin({ zeit, text, sprache: lang }) {
  const wann = new Date(String(zeit || ''));
  if (Number.isNaN(wann.getTime())) return { ok: false, grund: 'Zeit nicht verstanden' };
  if (wann.getTime() < Date.now() - 60000) return { ok: false, grund: 'Zeit liegt in der Vergangenheit' };
  if (wann.getTime() > Date.now() + 31 * 24 * 3600 * 1000) return { ok: false, grund: 'höchstens einen Monat im Voraus' };
  if (!String(text || '').trim()) return { ok: false, grund: 'kein Text' };
  return { ok: true, wann: wann.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { timeZone: 'Europe/Berlin', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) };
}

function neuerTermin({ zeit, text, sprache: lang }) {
  // Gemini schickt Berliner Ortszeit "YYYY-MM-DDTHH:MM"; der Laptop läuft in derselben Zeitzone
  const wann = new Date(String(zeit || ''));
  if (Number.isNaN(wann.getTime())) return { ok: false, grund: 'Zeit nicht verstanden' };
  if (wann.getTime() < Date.now() - 60000) return { ok: false, grund: 'Zeit liegt in der Vergangenheit' };
  if (wann.getTime() > Date.now() + 31 * 24 * 3600 * 1000) return { ok: false, grund: 'höchstens einen Monat im Voraus' };
  const sauber = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!sauber) return { ok: false, grund: 'kein Text' };
  const liste = ladeTermine();
  if (liste.length >= 20) return { ok: false, grund: 'zu viele Erinnerungen' };
  liste.push({ id: crypto.randomBytes(4).toString('hex'), zeit: wann.toISOString(), text: sauber, sprache: lang === 'de' ? 'de' : 'en' });
  speichereTermine(liste);
  const wannText = wann.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US', { timeZone: 'Europe/Berlin', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return { ok: true, wann: wannText };
}
function termineBeachten() {
  if (!zuhoerer.geraet.size) return; // Gerät gerade nicht verbunden: später sagen, nicht verlieren
  const liste = ladeTermine();
  const faellig = liste.filter((t) => new Date(t.zeit).getTime() <= Date.now());
  if (!faellig.length) return;
  speichereTermine(liste.filter((t) => !faellig.includes(t)));
  const n = namen();
  for (const t of faellig) {
    const text = t.sprache === 'de' ? `${n.senior}, du wolltest erinnert werden: ${t.text}.` : `${n.senior}, you asked me to remind you: ${t.text}.`;
    merke('model', text);
    sende('geraet', 'sagen', { text, grund: 'termin', sprache: t.sprache });
  }
}
setInterval(termineBeachten, 20000);

// Namen und Begriffe aus dem Familienprofil, damit die Spracherkennung sie richtig schreibt
// (Gradium "keywords": einzelne Wörter ohne Leerzeichen)
const NICHT_BOOSTEN = new Set(['Den', 'Die', 'Der', 'Das', 'War', 'Was', 'Ihr', 'Ihre', 'Nie', 'Bei', 'Mit', 'Und', 'Ein', 'Eine', 'Hat', 'Wenn', 'Jahre', 'Neues', 'Spielen', 'Enkel']);
// sprache 'en': nur Namen. Deutsche Profilwörter (Garten, Rosen) würden sonst englische Wörter
// verdrängen ("garden" würde zu "Garten").
function stichwoerter(sprache = 'any') {
  const p = speicher.holeProfil();
  const n = namen();
  if (sprache === 'en') {
    const namenListe = [n.senior, n.navia, n.familie, 'Navia', 'Paul', p.notfallName].filter(Boolean).map(String);
    return [...new Set(namenListe.flatMap((q) => q.match(/\p{Lu}[\p{L}-]{2,}/gu) || []))];
  }
  // Das Tabu-Thema bewusst nicht: Wörter daraus sollen nicht bevorzugt erkannt werden
  const quellen = [n.senior, n.navia, n.familie, 'Navia', p.notfallName, p.erinnerungen, p.hobbys, p.themen,
    ...(p.medizin || []).map((m) => m.name)];
  const woerter = new Set();
  for (const q of quellen) {
    for (const w of String(q || '').match(/\p{Lu}[\p{L}-]{2,}/gu) || []) {
      if (!NICHT_BOOSTEN.has(w)) woerter.add(w);
    }
  }
  return [...woerter];
}

// ---------------------------------------------------------------
// Der Kern: Ingrid hat etwas gesagt
// ---------------------------------------------------------------
async function verarbeiteSatz(text, geraetSprache = null) {
  // Sprache: die des Geräts (Pitch: Englisch, mit ?lang=de Deutsch). Nur wenn der Satz eindeutig
  // in der anderen Sprache ist, antwortet Navia in dieser.
  const standard = geraetSprache === 'de' || geraetSprache === 'en' ? geraetSprache : letzteSprache;
  const erkannteSprache = sprache.erkenneGenau(text, standard);
  const lang = erkannteSprache.sprache;
  letzteSprache = lang;
  const n = namen();
  tempoWunsch(text);

  // Schneller: Die Stimme wird schon jetzt verbunden. Gemini bekommt den Satz aber erst, wenn das lokale
  // Sicherheitsmodell (etwa 130 ms) sagt, dass es kein Notfall ist: Notfälle und Verdachtsfälle gehen nie in die Cloud.
  const stimme = oeffneStimme(lang);
  let sicherheitFertig = null;
  let geminiLauf = null;
  const starteGemini = () => geminiLauf || (geminiLauf = (async () => {
    try {
      const ergebnis = await gemini.antworte({
        verlauf, text, profil: speicher.holeProfil(), status: speicher.holeStatus(), sprache: lang,
        // Sucht Gemini im Netz, sagt das Gerät sofort einen kurzen Satz, statt still zu warten
        beiSuche: () => { if (!sicherheitFertig || sicherheitFertig === 'PLAUDERN') sende('geraet', 'warte', { text: sprache.satz('moment', lang, n), sprache: lang }); },
        beiErinnerung: (wunsch) => erinnerungVormerken(wunsch),
      });
      return { ergebnis };
    } catch (fehler) {
      return { fehler };
    }
  })());

  // 1. Sicherheitsmodell, lokal auf dem Gerät (kein Internet nötig)
  const erkannt = await absicht.erkenneAbsicht(text);
  // Bittet sie ausdrücklich, Hilfe oder die Notfallnummer zu rufen, ist das ein Notfall, auch wenn das Modell
  // nur "Plaudern" hört. ("Call the emergency number", "Ruf Hilfe", "Call an ambulance")
  const wunsch = sprache.hilfeWunsch(text);
  if (erkannt.label !== 'NOTFALL' && (wunsch === 'notfall' || wunsch === 'notfall112')) {
    erkannt.label = 'NOTFALL';
    erkannt.quelle = 'Bitte um Hilfe';
  }
  // Symptome ohne ausdrücklichen Hilferuf ("mir ist schwindlig, ich sehe doppelt"): als Verdacht behandeln.
  // Mit zweiter Sicherung fragt Navia dann einmal nach, statt einfach weiterzuplaudern.
  if (erkannt.label !== 'NOTFALL' && !rueckfrage && sprache.symptomVerdacht(text)) {
    erkannt.label = 'NOTFALL';
    erkannt.quelle = 'Symptom';
  }
  sicherheitFertig = erkannt.label;
  sende('demo', 'absicht', { label: erkannt.label, quelle: erkannt.quelle, ms: erkannt.ms });
  speicher.aendereStatus((s) => { s.zuletztGesprochen = new Date().toISOString(); });
  if (Date.now() - letztesGeredetEreignis > 10 * 60 * 1000) { // höchstens alle 10 Minuten
    letztesGeredetEreignis = Date.now();
    ereignis('geredet', '');
  }

  let antwort;
  let herkunft = 'fest';

  // Bestätigung einer vorgemerkten Erinnerung ("Soll ich dich ... erinnern?"): nur wenn kein Notfall im Spiel ist
  if (offeneErinnerung && !rueckfrage && erkannt.label !== 'NOTFALL' && erkannt.label !== 'TABLETTE_GENOMMEN') {
    const offen = offeneErinnerung; offeneErinnerung = null;
    const art = offen.bis > Date.now() ? sprache.antwortAufRueckfrage(text) : null;
    if (art === 'ja') {
      const r = neuerTermin(offen);
      antwort = r.ok ? (lang === 'de' ? `Gut, ich erinnere dich ${r.wann}.` : `Okay, I'll remind you on ${r.wann}.`) : (lang === 'de' ? 'Das hat leider nicht geklappt.' : "Sorry, that didn't work.");
      erkannt.label = 'PLAUDERN';
    } else if (art === 'nein') {
      antwort = lang === 'de' ? 'In Ordnung, dann lasse ich das.' : "All right, I won't set it.";
      erkannt.label = 'PLAUDERN';
    }
  }

  // Zweite Sicherung, Teil 2: Das ist die Antwort auf "Soll ich Anna anrufen?"
  if (antwort) {
    // schon beantwortet (Erinnerung bestätigt oder abgelehnt)
  } else if (rueckfrage) {
    const art = erkannt.label === 'NOTFALL' ? 'ja' : sprache.antwortAufRueckfrage(text);
    if (art === 'nein') {
      beendeRueckfrage();
      ereignis('entwarnung', '');
      erkannt.label = 'ENTWARNUNG';
      antwort = sprache.satz('entwarnung', lang, n);
    } else if (art === 'ja' || rueckfrage.versuche >= 1) {
      // Bestätigt, oder zweimal keine klare Antwort: lieber einmal zu oft anrufen als einmal zu wenig
      erkannt.label = 'NOTFALL';
      antwort = await notfallAusloesen(lang, art === 'ja' ? 'bestaetigt' : 'unklar');
    } else {
      rueckfrage.versuche++;
      rueckfrageUhr();
      erkannt.label = 'RUECKFRAGE';
      antwort = sprache.satz('rueckfrageNochmal', lang, n);
    }
  } else if (erkannt.label === 'NOTFALL' && S.rueckfrage) {
    // Zweite Sicherung, Teil 1: Verdacht auf Notfall. Erst nachfragen, Anna noch nicht alarmieren.
    starteRueckfrage(lang, wunsch);
    erkannt.label = 'RUECKFRAGE';
    antwort = sprache.satz('rueckfrage', lang, n);
  } else if (erkannt.label === 'NOTFALL') {
    antwort = await notfallAusloesen(lang, '');
    if (wunsch === 'notfall112') antwort += ' ' + sprache.satz('kein112', lang, n);
  } else if (wunsch === 'rueckruf') {
    // "Kannst du Anna anrufen?": Anna bekommt Bescheid, dass Ingrid mit ihr sprechen möchte
    antwort = (await rueckrufBitten(lang)) ? sprache.satz('rueckrufOk', lang, n) : sprache.satz('rueckrufFehler', lang, n);
  } else if (erkannt.label === 'TABLETTE_GENOMMEN') {
    if (!speicher.holeStatus().medikament.id) aktiviere(aktivesMedikament());
    speicher.aendereStatus((s) => {
      s.medikament.zustand = 'genommen';
      s.medikament.zeit = new Date().toISOString();
      s.medizinHeute = s.medizinHeute || {};
      s.medizinHeute[s.medikament.id] = { zustand: 'genommen', zeit: s.medikament.zeit };
    });
    ereignis('tablette_genommen', '');
    statusVerteilen();
    antwort = sprache.satz('genommen', lang, n);
  } else if (erkannt.label === 'NOCH_NICHT') {
    speicher.aendereStatus((s) => {
      if (s.medikament.zustand !== 'genommen') s.medikament.zustand = 'spaeter';
      if (!s.medikament.ersteErinnerung) { s.medikament.ersteErinnerung = new Date().toISOString(); s.medikament.erinnert = Math.max(1, s.medikament.erinnert); }
    });
    statusVerteilen();
    // Einfühlsam nachfragen (Gemini, läuft schon seit oben). Offline oder bei Fehler: fester Satz.
    const { ergebnis } = await starteGemini();
    if (ergebnis && ergebnis.text && !/\d\s*(mg|milligram|tablets?|pills?|Tabletten?)/i.test(ergebnis.text)) {
      antwort = ergebnis.text;
      herkunft = 'gemini';
    } else {
      antwort = sprache.satz('nochNicht', lang, n);
    }
  } else {
    // 2. Normales Gespräch: Gemini in der Cloud (mit Tavily-Suche), läuft schon seit oben
    const { ergebnis, fehler } = await starteGemini();
    if (ergebnis) {
      antwort = ergebnis.text || sprache.satz('fehler', lang, n);
      herkunft = 'gemini';
      // Gemini hat eine Erinnerung vorgemerkt: Navia fragt mit festen Worten nach, gespeichert wird erst nach "ja"
      if (offeneErinnerung && offeneErinnerung.neu) {
        offeneErinnerung.neu = false;
        const e = offeneErinnerung;
        antwort = lang === 'de' ? `Soll ich dich ${e.wannText} erinnern: ${e.text}? Sag einfach ja.` : `Shall I remind you on ${e.wannText}: ${e.text}? Just say yes.`;
        herkunft = 'fest';
      }
    } else {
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
  // Die Stimme fängt sofort an zu erzeugen; das Gerät holt den Ton mit tonId ab
  let tonId = null;
  const ausCache = tonAusCache(lang, antwort);
  if (ausCache) { if (stimme) stimme.abbrechen(); tonId = merkeTon(ausCache); }
  else if (stimme) { stimme.sprich(antwort); tonId = merkeTon(stimme); }
  return { antwort, absicht: erkannt.label, quelle: erkannt.quelle, ms: erkannt.ms, herkunft, sprache: lang, spracheSicher: erkannteSprache.sicher, tonId };
}

// ---------------------------------------------------------------
// Login der Familie: SMS-Code über Vonage Verify (2FA)
// Ohne Vonage-Schlüssel: simulierte SMS mit Zufallscode, klar als Demo markiert.
// ---------------------------------------------------------------
const sitzungen = new Map(); // token -> ablauf
const loginVersuche = []; // Zeitstempel, gegen Missbrauch (SMS-Pumping)
let offeneAnfrage = null; // { id | code, ablauf, fehlversuche }

function neueSitzung() {
  // Abgelaufene Sitzungen aufräumen, damit die Liste nicht endlos wächst
  const jetzt = Date.now();
  for (const [t, ablauf] of sitzungen) if (ablauf < jetzt) sitzungen.delete(t);
  const token = crypto.randomBytes(32).toString('hex');
  sitzungen.set(token, Date.now() + 12 * 60 * 60 * 1000);
  return token;
}

// Wert eines Kekses aus der Anfrage ('' wenn nicht da)
function keksWert(anfrage, name) {
  const keks = String(anfrage.headers.cookie || '').split(';').map((k) => k.trim()).find((k) => k.startsWith(name + '='));
  return keks ? keks.slice(name.length + 1) : '';
}

function hatSitzung(anfrage) {
  const token = keksWert(anfrage, 'navia_sitzung');
  if (!token) return false;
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

// ---------------------------------------------------------------
// Oma-Test: eine echte ältere Person spricht über einen geheimen Link mit Navia
// (der Laptop ist dann über einen Tunnel wie die VS-Code-Portweiterleitung erreichbar)
// ---------------------------------------------------------------
const GAST = { token: S.omaTest ? crypto.randomBytes(18).toString('base64url') : null, bis: Date.now() + 6 * 60 * 60 * 1000 };

// Kommt die Anfrage über einen Tunnel? Dann steht ein Domainname im Host (kein localhost, keine IP)
// oder ein Proxy hat X-Forwarded-For gesetzt. Das Handy im WLAN (Host = IP) zählt nicht dazu.
function ueberTunnel(anfrage) {
  const host = String(anfrage.headers.host || '').toLowerCase().replace(/:\d+$/, '');
  const istIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[');
  return Boolean(anfrage.headers['x-forwarded-for'] || anfrage.headers['x-forwarded-host']) || (host !== 'localhost' && !istIp);
}

function hatGast(anfrage) {
  if (!GAST.token || Date.now() > GAST.bis) return false;
  const keks = String(anfrage.headers.cookie || '').split(';').map((k) => k.trim()).find((k) => k.startsWith('navia_gast='));
  if (!keks) return false;
  const a = Buffer.from(keks.slice('navia_gast='.length)), b = Buffer.from(GAST.token);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Andere Geräte im WLAN (HOST=0.0.0.0, kein Tunnel): nur die Familien-App mit Login.
// Gerät, Demo, Prüfstand, Live-Daten und Test-Routen gibt es nur auf diesem Rechner.
const LAN_GET = new Set(['/app', '/app.webmanifest', '/api/status', '/api/info', '/api/login/ich']);
const LAN_POST = new Set(['/api/login/start', '/api/login/pruefen', '/api/login/lokal']);
function lanDarf(methode, weg) {
  if (weg.startsWith('/api/familie/')) return true; // dort prüft der Server die Sitzung
  if (methode === 'GET') return LAN_GET.has(weg) || /^\/(css|js|img|fonts)\/[\w./-]+$/.test(weg) || weg === '/favicon.ico';
  return methode === 'POST' && LAN_POST.has(weg);
}

// Was darf jemand von außen? Nur die Navia-Seite selbst, nie die Familien-App, die Demo oder den Prüfstand.
const GAST_GET = new Set(['/navia', '/api/status', '/api/info', '/api/geraet/live']);
const GAST_POST = new Set(['/api/geraet/ton', '/api/geraet/stimme', '/api/geraet/hoeren', '/api/geraet/live/start', '/api/geraet/live/ton',
  '/api/geraet/live/ende', '/api/geraet/zustand', '/api/geraet/sagen']);
function gastDarf(methode, weg) {
  if (methode === 'GET') return GAST_GET.has(weg) || /^\/(css|js|img|fonts|vendor)\/[\w./-]+$/.test(weg) || weg === '/favicon.ico';
  return methode === 'POST' && GAST_POST.has(weg);
}

function gastSeite(antwort, code, text) {
  antwort.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  antwort.end(`<!DOCTYPE html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Navia</title><body style="font:20px/1.5 system-ui;padding:40px;color:#432712;background:#F8F4EC"><p>${text}</p></body></html>`);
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

// Statische Dateien: Beim Start (und bei Bedarf neu) einmal alle Dateien in public/ auflisten.
// Ausgeliefert wird nur, was in dieser Liste steht. Der Pfad zum Lesen kommt immer aus der Liste,
// nie aus der Anfrage: So kann niemand mit ../ oder anderen Tricks fremde Dateien lesen.
let DATEIEN = new Map();
let letzteListe = 0;
function listeDateien() {
  const neu = new Map();
  const besuche = (ordner, vorne) => {
    for (const eintrag of fs.readdirSync(ordner, { withFileTypes: true })) {
      if (eintrag.name.startsWith('.')) continue;
      const voll = path.join(ordner, eintrag.name);
      const rel = vorne ? vorne + '/' + eintrag.name : eintrag.name;
      if (eintrag.isDirectory()) besuche(voll, rel);
      else if (eintrag.isFile()) neu.set(rel, voll);
    }
  };
  try { besuche(OEFFENTLICH, ''); } catch { /* Ordner fehlt: dann gibt es eben nichts */ }
  DATEIEN = neu;
  letzteListe = Date.now();
}
listeDateien();

function dateiSenden(antwort, relativ, bereich) {
  const schluessel = String(relativ || '').replace(/\\/g, '/');
  // Neue Datei (z.B. gerade von Elina abgelegt)? Liste höchstens alle 2 Sekunden neu einlesen
  if (!DATEIEN.has(schluessel) && Date.now() - letzteListe > 2000) listeDateien();
  const ziel = DATEIEN.get(schluessel);
  if (!ziel) { antwort.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return antwort.end('Not found'); }
  fs.readFile(ziel, (fehler, inhalt) => {
    if (fehler) { antwort.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return antwort.end('Not found'); }
    const typ = TYPEN[path.extname(ziel)] || 'application/octet-stream';
    // Videos: Safari und iPhone fragen nur ein Stück der Datei an (Range). Ohne Antwort 206 spielen sie nicht.
    const stueck = /^bytes=(\d*)-(\d*)$/.exec(bereich || '');
    if (stueck && typ.startsWith('video/')) {
      const anfang = stueck[1] ? Number(stueck[1]) : Math.max(0, inhalt.length - Number(stueck[2]));
      const ende = stueck[1] && stueck[2] ? Math.min(Number(stueck[2]), inhalt.length - 1) : inhalt.length - 1;
      if (anfang > ende || anfang >= inhalt.length) { antwort.writeHead(416, { 'Content-Range': `bytes */${inhalt.length}` }); return antwort.end(); }
      antwort.writeHead(206, { 'Content-Type': typ, 'Content-Range': `bytes ${anfang}-${ende}/${inhalt.length}`, 'Accept-Ranges': 'bytes', 'Content-Length': ende - anfang + 1, 'Cache-Control': 'no-cache' });
      return antwort.end(inhalt.subarray(anfang, ende + 1));
    }
    antwort.writeHead(200, { 'Content-Type': typ, 'Cache-Control': 'no-cache', ...(typ.startsWith('video/') ? { 'Accept-Ranges': 'bytes' } : {}) });
    antwort.end(inhalt);
  });
}

// ---------------------------------------------------------------
// Schutz vor DNS-Rebinding: Eine fremde Webseite kann ihren Namen auf
// 127.0.0.1 umbiegen und dann unseren Server ansprechen. Der Browser hält
// das für "gleiche Herkunft". Darum nehmen wir nur Anfragen an, deren
// Host-Kopf zu diesem Rechner gehört (localhost, eigene IP-Adressen)
// oder ausdrücklich in ERLAUBTE_HOSTS steht (z. B. ein Tunnel für die Demo).
// ---------------------------------------------------------------
function erlaubteHosts() {
  const namen = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (S.host && !['0.0.0.0', '::'].includes(S.host)) namen.add(S.host);
  // Hört der Server im WLAN (HOST=0.0.0.0), sind die eigenen Adressen erlaubt,
  // damit ein Handy im selben Netz die App über die IP öffnen kann.
  if (['0.0.0.0', '::'].includes(S.host)) {
    for (const liste of Object.values(os.networkInterfaces())) {
      for (const a of liste || []) namen.add(a.family === 'IPv6' || a.family === 6 ? `[${a.address}]` : a.address);
    }
  }
  const erlaubt = new Set();
  for (const n of namen) { erlaubt.add(n); erlaubt.add(`${n}:${S.port}`); }
  for (const extra of String(process.env.ERLAUBTE_HOSTS || '').split(',')) {
    const h = extra.trim().toLowerCase();
    if (h) erlaubt.add(h);
  }
  return erlaubt;
}
const ERLAUBTE_HOSTS = erlaubteHosts();
let letzteHostWarnung = 0;

function hostErlaubt(anfrage) {
  const host = String(anfrage.headers.host || '').trim().toLowerCase();
  if (ERLAUBTE_HOSTS.has(host)) return true;
  // Oma-Test: Lean öffnet bewusst einen VS-Code-Tunnel (Port 3333 weiterleiten). Dessen Adresse ist vorher
  // nicht bekannt, darum ist sie nur in diesem Modus erlaubt. Von außen ist dort ohnehin nur die Navia-Seite erreichbar.
  if (S.omaTest && /^[a-z0-9-]+-3333\.[a-z0-9-]+\.devtunnels\.ms$/.test(host)) return true;
  // Höchstens einmal pro Minute im Startfenster melden
  if (Date.now() - letzteHostWarnung > 60000) {
    letzteHostWarnung = Date.now();
    console.log(`Abgelehnt: unbekannter Host "${host}". Für einen Tunnel ERLAUBTE_HOSTS=${host} in schluessel.txt eintragen.`);
  }
  return false;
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

  // Über einen Tunnel: nur der Oma-Test mit gültigem Link, alles andere bleibt zu
  if (ueberTunnel(anfrage)) {
    if (!S.omaTest) return gastSeite(antwort, 403, 'Navia ist hier nicht erreichbar.');
    if (methode === 'GET' && weg === '/oma') {
      const k = Buffer.from(String(url.searchParams.get('k') || '')), t = Buffer.from(GAST.token);
      if (Date.now() > GAST.bis || k.length !== t.length || !crypto.timingSafeEqual(k, t)) return gastSeite(antwort, 403, 'Dieser Link gilt nicht mehr. Bitte frag Lean nach einem neuen.');
      antwort.writeHead(302, { 'Set-Cookie': `navia_gast=${GAST.token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${6 * 60 * 60}`, Location: '/navia?lang=de&gast=1', 'Cache-Control': 'no-store' });
      return antwort.end();
    }
    if (!hatGast(anfrage) || !gastDarf(methode, weg)) return gastSeite(antwort, 403, 'Bitte öffne den Link, den du von Lean bekommen hast.');
  } else if (!vonDiesemRechner(anfrage) && !lanDarf(methode, weg)) {
    return json(antwort, 403, { fehler: 'Only available on the Navia device itself.' });
  }

  // Seiten
  // Das Pitch-Deck fragt hier, ob die Demo läuft
  if (methode === 'GET' && weg === '/api/info') return json(antwort, 200, { navia: true });
  if (methode === 'GET' && (weg === '/' || weg === '/demo' || weg === '/demo/')) return dateiSenden(antwort, 'demo.html'); // /demo/ ruft das Pitch-Deck auf
  if (methode === 'GET' && weg === '/navia') return dateiSenden(antwort, 'navia.html');
  if (methode === 'GET' && weg === '/app') return dateiSenden(antwort, 'app.html');
  if (methode === 'GET' && weg === '/stimmen') return dateiSenden(antwort, 'stimmen.html'); // Stimmen-Probe für Navia
  if (methode === 'GET' && weg === '/pruefstand') return dateiSenden(antwort, 'pruefstand.html'); // Lärmtest (Messung)
  if (methode === 'GET' && weg === '/verbinden') return dateiSenden(antwort, 'verbinden.html'); // Entwurf: Pop-up zum Verbinden
  if (methode === 'GET' && !weg.startsWith('/api/')) return dateiSenden(antwort, weg.slice(1), anfrage.headers.range);

  if (methode === 'POST' && !gleicheHerkunft(anfrage)) return json(antwort, 403, { fehler: 'Fremde Herkunft' });

  // --- Status: welche Partner sind echt verbunden ---
  if (methode === 'GET' && weg === '/api/status') {
    const ollama = await absicht.pruefeOllama();
    return json(antwort, 200, {
      dienste: { ...S.dienste(), vonageAnruf: vonage.anrufEingerichtet() },
      gradiumLeer: gradium.guthabenLeer(),
      ollama: { laeuft: ollama.laeuft, modellDa: ollama.modellDa, modell: S.ollamaModell },
      offline: netz.istOffline(), browserCloud: S.browserCloud, senior: S.seniorName, navia: S.naviaName, familie: S.familieName,
      sprache: letzteSprache, hallo: { en: sprache.satz('hallo', 'en', namen()), de: sprache.satz('hallo', 'de', namen()) },
      aicoustics: aicoustics.zustand(),
      // Namen der amerikanischen Stimmen (für die Stimmenwahl in der App)
      stimmenEn: gradium.usStimmen() ? gradium.usStimmen().namen : null,
    });
  }

  // --- Gerät ---
  if (methode === 'GET' && weg === '/api/geraet/live') {
    // Das Gerät sagt beim Verbinden seine Sprache: Erinnerungen kommen dann gleich richtig
    const l = url.searchParams.get('lang');
    if ((l === 'en' || l === 'de') && !verlauf.length) letzteSprache = l;
    return sseStart(anfrage, antwort, 'geraet');
  }

  // Stimme als Strom: { id } (vorbereitet beim Antworten) oder { text, lang } (Erinnerung, "Moment")
  // Antwort: roher Ton (PCM 16 Bit mono), Abtastrate im Kopf X-Rate. 204 = kein Strom, Gerät nimmt den Ersatz.
  if (methode === 'POST' && weg === '/api/geraet/ton') {
    const { id, text, lang, stimme } = await leseJson(anfrage);
    let sitzung = id ? tonSitzungen.get(String(id)) : null;
    if (id) tonSitzungen.delete(String(id));
    if (!sitzung && text && !stimme) sitzung = tonAusCache(lang === 'de' ? 'de' : 'en', text);
    if (!sitzung && text) {
      const l = lang === 'de' ? 'de' : 'en';
      // stimme: nur für die Stimmen-Probe (eine Katalog-ID zum Anhören)
      sitzung = oeffneStimme(l, stimme && /^[\w-]{6,40}$/.test(String(stimme)) ? String(stimme) : null);
      if (sitzung) sitzung.sprich(String(text).slice(0, 1200));
    }
    if (!sitzung) { antwort.writeHead(204); return antwort.end(); }
    let begonnen = false;
    const starte = () => {
      if (begonnen) return;
      begonnen = true;
      antwort.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Rate': String(sitzung.rate) });
    };
    // Legt das Gerät auf (Ingrid redet rein), Gradium sofort stoppen
    antwort.on('close', () => { if (!antwort.writableFinished && !sitzung.fertig()) sitzung.abbrechen(); });
    return new Promise((fertig) => {
      sitzung.hoerZu(
        (stueck) => { starte(); antwort.write(stueck); },
        (fehler) => {
          if (fehler && !begonnen) {
            // Bei leerem Guthaben nur einmal pro Minute melden, sonst läuft das Fenster voll
            if (fehler.message !== 'abgebrochen' && !(gradium.guthabenLeer() && Date.now() - letzteGuthabenMeldung < 60000)) {
              letzteGuthabenMeldung = Date.now();
              console.log(fehler.message);
            }
            antwort.writeHead(204); antwort.end(); return fertig();
          }
          starte(); antwort.end(); fertig();
        },
      );
    });
  }

  // Stimmen-Probe (/stimmen): Katalog-Stimmen von Gradium anhören und eine für Navia wählen
  if (methode === 'GET' && weg === '/api/geraet/stimmen') {
    const l = url.searchParams.get('lang') === 'de' ? 'de' : 'en';
    try {
      return json(antwort, 200, { gewaehlt: stimmeEigen[l] || gradium.stimmeFuer(l, speicher.holeProfil().stimme), stimmen: await gradium.stimmenListe(l) });
    } catch (fehler) {
      return json(antwort, 502, { fehler: fehler.message });
    }
  }
  if (methode === 'POST' && weg === '/api/geraet/stimme-wahl') {
    const { id, lang } = await leseJson(anfrage);
    const l = lang === 'de' ? 'de' : 'en';
    if (id && !/^[\w-]{6,40}$/.test(String(id))) return json(antwort, 400, { fehler: 'ungültig' });
    if (id) stimmeEigen[l] = String(id); else delete stimmeEigen[l];
    try { fs.mkdirSync(path.dirname(STIMME_DATEI), { recursive: true }); fs.writeFileSync(STIMME_DATEI, JSON.stringify(stimmeEigen)); } catch { /* egal */ }
    fuelleTonCache().catch(() => {});
    return json(antwort, 200, { ok: true, gewaehlt: stimmeEigen[l] || null });
  }

  if (methode === 'POST' && weg === '/api/geraet/hoeren') {
    // WAV-Aufnahme vom Mikrofon -> Text (Gradium)
    if (gradium.guthabenLeer()) return json(antwort, 503, { fehler: 'kein guthaben' });
    try {
      let wav = await lesen(anfrage, 3 * 1024 * 1024);
      // ai-coustics säubert den Ton (roh=1: ohne, für den Vergleich im Prüfstand)
      if (aicoustics.aktiv() && url.searchParams.get('roh') !== '1') wav = aicoustics.saeubereWav(wav);
      // Leise Stimmen behutsam anheben (ausgleich=0 schaltet das für Vergleiche ab)
      if (url.searchParams.get('roh') !== '1' && url.searchParams.get('ausgleich') !== '0') wav = lautheit.gleicheWavAus(wav);
      // Sprache des laufenden Gesprächs (vom Gerät), sonst erkennt Gradium sie selbst
      const hinweis = ['de', 'en'].includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'any';
      const text = await gradium.hoeren(wav, hinweis, stichwoerter(hinweis));
      return json(antwort, 200, { text });
    } catch (fehler) {
      if (!fehler.offline) console.log('Gradium STT:', fehler.message);
      return json(antwort, fehler.offline ? 503 : 502, { fehler: fehler.offline ? 'offline' : 'stt' });
    }
  }

  // Live-Erkennung (schneller): Gerät meldet Beginn, schickt Ton in kleinen Stücken, meldet Ende
  if (methode === 'POST' && weg === '/api/geraet/live/start') {
    if (gradium.guthabenLeer()) return json(antwort, 503, { fehler: 'kein guthaben' });
    if (!gradium.liveVerfuegbar() || netz.istOffline()) return json(antwort, 503, { fehler: 'live nicht verfügbar' });
    // Höchstens zwei gleichzeitig (ein Gerät, ein Ersatz), alte zuerst schließen
    while (liveSitzungen.size >= 2) { const [alteId, alte] = liveSitzungen.entries().next().value; alte.abbrechen(); liveSitzungen.delete(alteId); }
    const hinweis = ['de', 'en'].includes(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'any';
    const id = crypto.randomBytes(8).toString('hex');
    try {
      // schwelle und delay nur zum Feinabstimmen (eval/satzende), das Gerät schickt sie nicht
      const feinschliff = { schwelle: url.searchParams.get('schwelle'), delay: url.searchParams.get('delay') };
      const live = gradium.starteLive(hinweis, stichwoerter(hinweis), feinschliff);
      // ai-coustics: jeder Ton-Schnipsel wird gesäubert, bevor er zu Gradium geht
      live.filter = aicoustics.aktiv() && url.searchParams.get('roh') !== '1' ? aicoustics.neuerFilter() : null;
      // Danach leise Sprache anheben, damit Gradium auch Flüstern und leises Sprechen versteht
      live.ausgleich = url.searchParams.get('roh') !== '1' && url.searchParams.get('ausgleich') !== '0' ? lautheit.neuerAusgleich() : null;
      liveSitzungen.set(id, live);
    } catch (fehler) {
      console.log('Gradium Live:', fehler.message);
      return json(antwort, 503, { fehler: 'live nicht verfügbar' });
    }
    setTimeout(() => { const l = liveSitzungen.get(id); if (l) { l.abbrechen(); liveSitzungen.delete(id); } }, 70000);
    return json(antwort, 200, { id });
  }
  if (methode === 'POST' && weg === '/api/geraet/live/ton') {
    const sitzung = liveSitzungen.get(url.searchParams.get('id') || '');
    if (!sitzung) return json(antwort, 404, { fehler: 'unbekannt' });
    let ton = await lesen(anfrage, 256 * 1024);
    if (sitzung.filter) { try { ton = sitzung.filter.verarbeite(ton); } catch (f) { console.log('ai-coustics:', f.message); sitzung.filter = null; } }
    if (sitzung.ausgleich) ton = sitzung.ausgleich.verarbeite(ton);
    sitzung.sende(ton);
    // Antwort sagt dem Gerät, ob Ingrid laut Gradium fertig ist (dann hört es sofort auf aufzunehmen)
    return json(antwort, 200, sitzung.zustand());
  }
  if (methode === 'POST' && weg === '/api/geraet/live/ende') {
    const id = url.searchParams.get('id') || '';
    const sitzung = liveSitzungen.get(id);
    if (!sitzung) return json(antwort, 404, { fehler: 'unbekannt' });
    liveSitzungen.delete(id);
    if (url.searchParams.get('abbrechen') === '1') { sitzung.abbrechen(); return json(antwort, 200, { ok: true }); }
    try {
      return json(antwort, 200, { text: await sitzung.ende() });
    } catch (fehler) {
      console.log(fehler.message);
      return json(antwort, 502, { fehler: 'stt' });
    }
  }

  if (methode === 'POST' && weg === '/api/geraet/sagen') {
    const { text, lang } = await leseJson(anfrage);
    const satzText = String(text || '').trim().slice(0, 1000);
    if (!satzText) return json(antwort, 400, { fehler: 'Kein Text' });
    return json(antwort, 200, await verarbeiteSatz(satzText, lang));
  }

  // Test-Schnittstellen (Prüfstand, Modellvergleich) nur von diesem Rechner aus:
  // sie kosten Guthaben bei Gemini und Gradium und brauchen keinen Zugriff von außen.
  if (weg.startsWith('/api/test/') && !vonDiesemRechner(anfrage)) return json(antwort, 403, { fehler: 'Not allowed' });

  // Prüfstand (Lärmtest): nur einordnen, ohne Folgen (keine SMS, kein Alarm, kein Verlauf)
  if (methode === 'POST' && weg === '/api/test/absicht') {
    const { text } = await leseJson(anfrage);
    const erkannt = await absicht.erkenneAbsicht(String(text || '').slice(0, 500));
    const wunsch = sprache.hilfeWunsch(text);
    const label = erkannt.label !== 'NOTFALL' && (wunsch === 'notfall' || wunsch === 'notfall112') ? 'NOTFALL' : erkannt.label;
    return json(antwort, 200, { label, quelle: erkannt.quelle, ms: erkannt.ms });
  }

  // Nur zum Vergleichen von Gemini-Modellen (eval/modelle): eine Antwort ohne Verlauf und ohne Folgen
  if (methode === 'POST' && weg === '/api/test/antwort') {
    const { text, modell, denken, lang } = await leseJson(anfrage);
    const ERLAUBT = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.6-flash', 'gemini-3.7-flash', 'gemini-flash-latest', 'gemini-flash-lite-latest'];
    const start = Date.now();
    try {
      const ergebnis = await gemini.antworte({
        verlauf: [], text: String(text || '').slice(0, 500), profil: speicher.holeProfil(), status: speicher.holeStatus(), sprache: lang === 'de' ? 'de' : 'en',
        modellWunsch: ERLAUBT.includes(modell) ? modell : null, denken: ['minimal', 'low', 'medium'].includes(denken) ? denken : 'minimal',
        // Im Test nichts speichern, nur so tun als ob
        beiErinnerung: ({ zeit }) => ({ ok: true, wann: String(zeit || ''), test: true }),
      });
      return json(antwort, 200, { text: ergebnis.text, modell: ergebnis.modell, ms: Date.now() - start });
    } catch (fehler) {
      return json(antwort, 502, { fehler: fehler.message, ms: Date.now() - start });
    }
  }

  if (methode === 'POST' && weg === '/api/geraet/zustand') {
    const { zustand } = await leseJson(anfrage);
    if (['ruhe', 'hoert', 'denkt', 'spricht', 'alarm'].includes(zustand) && zustand !== praesenz.zustand) {
      praesenz = { zustand, seit: new Date().toISOString() };
      sende('familie', 'praesenz', praesenz);
    }
    return json(antwort, 200, { ok: true });
  }

  if (methode === 'POST' && weg === '/api/geraet/stimme') {
    // Text -> Sprache (Gradium). 204 = Gerät nimmt die eingebaute Browser-Stimme.
    const { text, lang } = await leseJson(anfrage);
    try {
      const l = lang === 'de' ? 'de' : 'en';
      const wav = await gradium.sprechen(String(text || '').slice(0, 600), l, stimmeFuerGeraet(l), tempoVersatz);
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
    // Zuerst die Bremse, für jede Nummer: höchstens 3 Versuche in 10 Minuten (gegen SMS-Pumping und Raten)
    const jetzt = Date.now();
    while (loginVersuche.length && loginVersuche[0] < jetzt - 10 * 60000) loginVersuche.shift();
    if (loginVersuche.length >= 3) return json(antwort, 429, { fehler: 'Too many attempts. Please try again in 10 minutes.' });
    loginVersuche.push(jetzt);
    // Immer dieselbe Antwort, egal ob die Nummer stimmt: so verrät die Seite nicht, welche Nummer hinterlegt ist
    const kennung = crypto.randomBytes(18).toString('base64url');
    const keks = { 'Set-Cookie': `navia_anmeldung=${kennung}; HttpOnly; SameSite=Strict; Path=/api/login; Max-Age=300` };
    const gleich = { ok: true, an: verdeckt(telefon) };
    // Ohne Vonage gibt es den simulierten Code nur auf diesem Rechner, für jede Nummer gleich (verrät nichts)
    if (!vonage.eingerichtet() && !vonDiesemRechner(anfrage)) return json(antwort, 503, { fehler: 'SMS login is not set up on this Navia.' });
    if (vonage.normalisiereNummer(telefon) !== vonage.normalisiereNummer(S.familieTelefon)) {
      // So lange warten wie ein echter SMS-Versand dauert, damit die Antwortzeit nichts verrät
      await new Promise((r) => setTimeout(r, 700 + crypto.randomInt(0, 600)));
      return json(antwort, 200, gleich, keks);
    }

    if (!vonage.eingerichtet()) {
      // Demo ohne Vonage: simulierte SMS (nur auf diesem Rechner, siehe oben)
      const code = String(crypto.randomInt(100000, 1000000));
      offeneAnfrage = { code, kennung, ablauf: jetzt + 5 * 60000, fehlversuche: 0 };
      return json(antwort, 200, { ...gleich, demoSms: code }, keks);
    }
    try {
      const id = await vonage.starteVerifizierung(S.familieTelefon);
      offeneAnfrage = { id, kennung, ablauf: jetzt + 5 * 60000, fehlversuche: 0 };
      return json(antwort, 200, gleich, keks);
    } catch (fehler) {
      console.log('Login:', fehler.message);
      return json(antwort, 502, { fehler: 'The SMS could not be sent.' });
    }
  }

  if (methode === 'POST' && weg === '/api/login/pruefen') {
    const { code } = await leseJson(anfrage);
    const c = String(code || '').trim();
    if (!offeneAnfrage || offeneAnfrage.ablauf < Date.now()) return json(antwort, 400, { fehler: 'The code has expired. Please request a new one.' });
    // Nur wer den Code angefordert hat (Keks aus /api/login/start), darf raten. Fremde können die Anfrage so nicht verbrauchen.
    const mitgebracht = Buffer.from(keksWert(anfrage, 'navia_anmeldung')), erwartet = Buffer.from(offeneAnfrage.kennung || '');
    if (mitgebracht.length !== erwartet.length || !crypto.timingSafeEqual(mitgebracht, erwartet)) return json(antwort, 400, { fehler: 'Please request a new code on this phone.' });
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
      return json(antwort, 200, { ok: true }, { 'Set-Cookie': [sitzungsKeks(neueSitzung()), 'navia_anmeldung=; HttpOnly; SameSite=Strict; Path=/api/login; Max-Age=0'] });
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
    // Nachricht an Mama: Navia spricht sie bei Ingrid laut aus (gespeichert wird nur das Label)
    if (methode === 'POST' && weg === '/api/familie/nachricht') {
      const { text } = await leseJson(anfrage);
      const inhalt = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 240);
      if (!inhalt) return json(antwort, 400, { fehler: 'Empty message' });
      if (zuhoerer.geraet.size === 0) return json(antwort, 409, { fehler: 'Navia is not connected right now' });
      const lang = sprache.erkenne(inhalt, letzteSprache);
      const n = namen();
      const satzText = lang === 'de' ? `${n.senior}, eine Nachricht von ${S.familieName}: ${inhalt}` : `${n.senior}, a message from ${S.familieName}: ${inhalt}`;
      merke('model', satzText);
      sende('geraet', 'sagen', { text: satzText, grund: 'nachricht', sprache: lang });
      ereignis('nachricht', '');
      statusVerteilen();
      return json(antwort, 200, { ok: true });
    }
    // Erinnerung jetzt auslösen (für ein bestimmtes Medikament)
    if (methode === 'POST' && weg === '/api/familie/erinnern') {
      const { id } = await leseJson(anfrage);
      if (zuhoerer.geraet.size === 0) return json(antwort, 409, { fehler: 'Navia is not connected right now' });
      erinnere('erinnerung', typeof id === 'string' ? id : null);
      return json(antwort, 200, { ok: true });
    }
    // Testton: Navia sagt einen kurzen Satz (Service)
    if (methode === 'POST' && weg === '/api/familie/testton') {
      if (zuhoerer.geraet.size === 0) return json(antwort, 409, { fehler: 'Navia is not connected right now' });
      const n = namen();
      const satzText = letzteSprache === 'de' ? `Hallo ${n.senior}, das ist ein kurzer Test. Ich funktioniere.` : `Hello ${n.senior}, this is a quick test. I'm working fine.`;
      sende('geraet', 'sagen', { text: satzText, grund: 'test', sprache: letzteSprache });
      return json(antwort, 200, { ok: true });
    }
    // Stimme probehören: kurzer Satz in der gewählten Stimme (Gradium). 204 = kein Gradium, App nimmt die Browser-Stimme
    if (methode === 'POST' && weg === '/api/familie/stimme-probe') {
      const { stil, lang } = await leseJson(anfrage);
      const n = namen();
      const satzText = lang === 'de' ? `Hallo ${n.senior}, ich bin ${n.navia}. Wollen wir ein bisschen über deinen Garten reden?` : `Hello ${n.senior}, I'm ${n.navia}. Shall we have a little chat about your garden?`;
      try {
        const wav = await gradium.sprechen(satzText, lang === 'de' ? 'de' : 'en', ['warm', 'froh', 'tief'].includes(stil) ? stil : 'warm');
        antwort.writeHead(200, { 'Content-Type': 'audio/wav', 'Cache-Control': 'no-store' });
        return antwort.end(wav);
      } catch (fehler) {
        if (!fehler.offline) console.log('Stimmprobe:', fehler.message);
        antwort.writeHead(204, { 'X-Navia-Text': encodeURIComponent(satzText) });
        return antwort.end();
      }
    }
    // Service: echter Zustand von Gerät, Modell, Internet und Partnern
    if (methode === 'GET' && weg === '/api/familie/service') {
      const ollama = await absicht.pruefeOllama();
      let internet = null;
      if (!netz.istOffline()) {
        const start = Date.now();
        try { await fetch('https://www.gstatic.com/generate_204', { signal: AbortSignal.timeout(3000) }); internet = Date.now() - start; } catch { internet = null; }
      }
      return json(antwort, 200, {
        geraetVerbunden: zuhoerer.geraet.size > 0,
        offline: netz.istOffline(),
        internetMs: internet,
        ollama: { laeuft: ollama.laeuft, modellDa: ollama.modellDa, modell: S.ollamaModell },
        dienste: { ...S.dienste(), vonageAnruf: vonage.anrufEingerichtet() },
        version: VERSION,
        gestartet: GESTARTET,
      });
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
      sitzungen.delete(keksWert(anfrage, 'navia_sitzung'));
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
      zeitVersatzMinuten = 0; verlauf = []; letztesGeredetEreignis = 0; tempoVersatz = 0;
      speicher.zuruecksetzen();
      statusVerteilen();
      return json(antwort, 200, { ok: true });
    }
  }

  return json(antwort, 404, { fehler: 'Unknown' });
}

const server = http.createServer(async (anfrage, antwort) => {
  sicherheitsKoepfe(antwort);
  // Fremder Host-Kopf (DNS-Rebinding): gar nicht erst bearbeiten
  if (!hostErlaubt(anfrage)) { antwort.writeHead(421, { 'Content-Type': 'text/plain; charset=utf-8' }); return antwort.end('Misdirected request'); }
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
  console.log('  Familien-App auf diesem Laptop ohne SMS-Code: ' + (S.lokalOhneLogin ? 'an' : 'aus (LOKAL_OHNE_LOGIN=ja in schluessel.txt)'));
  {
    const tel = speicher.holeProfil().notfallTelefon || S.familieTelefon;
    const weg = vonage.anrufEingerichtet() && tel ? 'echter Anruf (Vonage), sonst klingelt Annas App'
      : S.demoAnruf ? 'Annas App klingelt (die Familien-App muss offen sein). Echter Anruf: Vonage-Anruf und ANNA_TELEFON in schluessel.txt'
      : 'KEIN Anruf möglich: Vonage-Anruf oder DEMO_ANRUF=ja einrichten';
    console.log('  Notfall: ' + weg + (tel && vonage.eingerichtet() ? ', plus SMS' : ''));
    console.log('  Zweite Sicherung (Rückfrage vor dem Alarm): ' + (S.rueckfrage ? 'an' : 'aus'));
  }
  if (S.omaTest) {
    console.log('');
    console.log(`  OMA-TEST AN: ${S.seniorName}, Daten in "${S.datenOrdner}", Link gilt 6 Stunden`);
    // Der geheime Teil des Links steht nicht in der Konsole (Logs, Bildschirm teilen), sondern in einer Datei nur für diesen Nutzer
    const linkDatei = path.join(S.wurzel, S.datenOrdner, 'oma-link.txt');
    try { fs.mkdirSync(path.dirname(linkDatei), { recursive: true }); fs.writeFileSync(linkDatei, `/oma?k=${GAST.token}\n`, { mode: 0o600 }); } catch { /* egal */ }
    console.log(`  Link für Oma = Adresse aus der VS-Code-Portweiterleitung + Teil aus ${path.relative(S.wurzel, linkDatei)}`);
  }
  console.log(`  Sicherheitsmodell: ${ollama.laeuft ? (ollama.modellDa ? S.ollamaModell + ' läuft lokal' : S.ollamaModell + ' fehlt in Ollama, Regeln aktiv') : 'Ollama läuft nicht, Regeln aktiv'}`);
  console.log('');
  // Modell vorab laden, damit schon der erste Satz in der Demo schnell erkannt wird
  if (ollama.modellDa) {
    const ms = await absicht.aufwaermen();
    if (ms !== null) console.log(`  Modell geladen (${ms} ms), bereit.`);
  }
  // Schlagzeilen des Tages schon mal holen: dann antwortet Navia auf "What's new?" sofort
  for (const l of ['en', 'de']) {
    require('./lib/nachrichten').schlagzeilen(l)
      .then((s) => { if (s) console.log(`  Schlagzeilen ${l} bereit (${s.liste.length}, ${s.liste[0].seite})`); })
      .catch(() => {});
  }
  // Amerikanische Stimmen aus dem Gradium-Katalog holen
  gradium.ladeUsStimmen()
    .then((st) => { if (st) console.log(`  US-Stimmen: ${st.namen.warm}, ${st.namen.froh}, ${st.namen.tief}`); })
    .catch((f) => console.log('  US-Stimmen nicht geladen:', f.message))
    .then(() => aicoustics.vorbereiten())
    .then((z) => console.log(`  ai-coustics: ${z.aktiv ? 'aktiv, ' + z.grund : 'aus (' + z.grund + ')'}`))
    .then(() => fuelleTonCache())
    .then((n) => { if (n) console.log(`  Feste Sätze in Navias Stimme bereit (${n}), auch für offline.`); })
    .catch(() => {});
});
