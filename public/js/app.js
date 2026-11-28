// Familien-App für Anna: Anmelden mit SMS-Code (Vonage Verify), dann Mamas Tag live.
// Anna sieht nur Labels mit Uhrzeit, nie Gesprächsinhalte.
// Navia steht als 3D-Modell in der Farbe, die die Familie gekauft hat (wie ein Auto in der BMW-App).

import { spiele } from '/js/schmetterling.js';

const $ = (id) => document.getElementById(id);
const { t, lang, uhr, FARBEN } = window.Navia;

let quelle = null;       // Live-Verbindung zum Server
let stand = null;        // letzter Status vom Server
let profil = null;       // Mamas Profil
let ausstellung = null;  // das 3D-Modell (null, wenn der Browser kein WebGL kann)
let vorschau = null;     // Farbe, die gerade im Ausstellungsraum angeschaut wird
let ideeGewaehlt = null; // angetipptes Gesprächsthema
let gestartet = false;
let ersteAnzeige = true; // beim ersten Bild keine Wechsel-Animationen

// ---------- Kleine Helfer ----------
const setze = (id, text) => { if ($(id)) $(id).textContent = text; };
const farbe = (id) => FARBEN.find((f) => f.id === id) || FARBEN[0];
const farbName = (id) => farbe(id)[lang];

// Satz mit kursivem Mittelteil, z.B. "Mum is doing *fine* today."
function satzMitKursiv(ziel, [vorne, kursiv, hinten]) {
  const em = document.createElement('em');
  em.textContent = kursiv;
  ziel.replaceChildren(vorne, em, hinten);
}

async function post(url, daten) {
  const antwort = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten || {}) });
  const json = await antwort.json().catch(() => ({}));
  if (!antwort.ok) throw new Error(json.fehler || 'Error');
  return json;
}

function haken() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5');
  svg.append(p);
  return svg;
}

// ---------- Texte (Englisch oder Deutsch) ----------
satzMitKursiv($('tLoginTitel'), t.loginTitel);
setze('tNummer', t.deineNummer); setze('tSenden', t.codeSenden); setze('tCode', t.codeAusSms);
setze('tAnmelden', t.anmelden); setze('nochmal', t.andereNummer); setze('tZweiSchritte', t.zweiSchritte);
setze('smsApp', t.nachrichten); setze('smsJetzt', t.jetzt);
setze('tAnrufen', t.anrufen); setze('erledigt', t.erledigt); setze('tCheck', t.checks); setze('checkTitel', t.checkTitel);
setze('tGeredet', t.geredet); setze('tTablette', t.tablettePille);
setze('tIdee', t.idee); setze('tHeute', t.heute); setze('tPrivat', t.privat); setze('leer', t.leer);
setze('tDeineNavia', t.deineNavia); setze('tDrehen', t.drehen);
setze('tProfilKlein', t.profilKlein); setze('tProfilTitel', t.profilTitel); setze('tProfilText', t.profilText);
setze('lMedikament', t.felder.medikament); setze('lUhrzeit', t.felder.uhrzeit); setze('lErinnerungen', t.felder.erinnerungen);
setze('lHobbys', t.felder.hobbys); setze('lThemen', t.felder.themen); setze('lTabu', t.felder.tabu);
setze('speichern', t.speichern); setze('abmelden', t.abmelden); setze('nHeute', t.nHeute); setze('nProfil', t.nProfil);
$('zuEinstellungen').setAttribute('aria-label', t.nProfil);
$('leisteAnruf').setAttribute('aria-label', t.anrufen);
$('datum').textContent = new Date().toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
// Im deutschen Profil heißt das Feld "medikament", im englischen "medikamentEn"
document.querySelector('[name="medikamentEn"]').name = lang === 'de' ? 'medikament' : 'medikamentEn';

// ---------- Bereiche ----------
function zeige(bereich) {
  $('login').hidden = bereich !== 'login';
  $('app').hidden = bereich !== 'app';
}

function zeigeAnsicht(name) {
  document.body.dataset.ansicht = name;
  $('ansichtHeute').hidden = name !== 'heute';
  $('ansichtNavia').hidden = name !== 'navia';
  $('ansichtEinstellungen').hidden = name !== 'einstellungen';
  for (const knopf of document.querySelectorAll('.leiste-mitte button')) knopf.classList.toggle('aktiv', knopf.dataset.ziel === name);
  // Das 3D-Modell wandert mit in die Ansicht
  if (ausstellung && name !== 'einstellungen') ausstellung.zeigeIn($(name === 'navia' ? 'ausstellungNavia' : 'ausstellungHeute'));
  if (name === 'navia') { vorschau = profil?.farbe || stand?.geraet?.farbe; zeigeFarben(); }
  if (name === 'einstellungen') fuelleProfil();
  window.scrollTo({ top: 0 });
}

for (const knopf of document.querySelectorAll('.leiste-mitte button')) knopf.addEventListener('click', () => zeigeAnsicht(knopf.dataset.ziel));
$('zuEinstellungen').addEventListener('click', () => zeigeAnsicht('einstellungen'));

// ---------- Anmelden ----------
$('nummerForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('meldung').textContent = '';
  try {
    const daten = await post('/api/login/start', { telefon: $('nummer').value });
    $('nummerForm').hidden = true;
    $('codeForm').hidden = false;
    $('code').focus();
    if (daten.demoSms) zeigeSms(daten.demoSms);
  } catch (fehler) {
    $('meldung').textContent = fehler.message;
  }
});

// Simulierte SMS oben im Handy (nur ohne Vonage). Antippen trägt den Code ein.
function zeigeSms(code) {
  $('smsInhalt').textContent = t.smsText(code);
  $('smsDemo').textContent = t.demoSms;
  $('sms').hidden = false;
  $('sms').onclick = () => { $('code').value = code; $('sms').hidden = true; $('code').focus(); };
}

$('codeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('meldung').textContent = '';
  try {
    await post('/api/login/pruefen', { code: $('code').value });
    $('sms').hidden = true;
    starte();
  } catch (fehler) {
    $('meldung').textContent = fehler.message;
    $('code').select();
  }
});

$('nochmal').addEventListener('click', () => {
  $('codeForm').hidden = true;
  $('nummerForm').hidden = false;
  $('code').value = '';
  $('sms').hidden = true;
});

$('abmelden').addEventListener('click', async () => {
  await post('/api/familie/abmelden').catch(() => {});
  if (quelle) quelle.close();
  zeige('login');
});

$('erledigt').addEventListener('click', () => post('/api/familie/notfall-erledigt').catch(() => {}));

// ---------- Heute ----------
function zeigeStatus(s) {
  stand = s;
  document.body.dataset.ampel = s.ampel;

  // Großes Wort wie "ALLES OK" in der Auto-App, Zeile für Zeile
  const wort = $('wort');
  const neu = t.wort[s.ampel].join(' ');
  if (wort.dataset.text !== neu) {
    wort.dataset.text = neu;
    wort.replaceChildren(...t.wort[s.ampel].map((zeile) => { const z = document.createElement('span'); z.textContent = zeile; return z; }));
    passeWortAn();
    if (!ersteAnzeige) wort.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 600, easing: 'cubic-bezier(.2,.75,.2,1)' });
  }
  const letzte = s.ereignisse[0]?.zeit || s.zuletztGesprochen;
  setze('aktualisiert', letzte ? (s.offline ? t.zuletztVerbunden(uhr(letzte)) : t.aktualisiert(uhr(letzte))) : '');

  // Ein Satz zur Lage
  let lage = t.nochNichtGeredet;
  if (s.ampel === 'notfall') lage = t.notfallSatz(uhr(s.notfall.zeit), s.notfall.gemeldet);
  else if (s.ampel === 'tablette') lage = t.tabletteSatz(uhr(s.medikament.ersteErinnerung || new Date().toISOString()));
  else if (s.zuletztGesprochen) lage = t.zuletzt(uhr(s.zuletztGesprochen)) + '.';
  setze('lageSatz', lage);

  // Schild neben dem Modell
  const meine = s.geraet?.farbe || 'abendpflaume';
  setze('schildName', 'Navia, ' + farbName(meine));
  const raum = s.geraet?.raum === 'Wohnzimmer' || !s.geraet?.raum ? t.wohnzimmer : s.geraet.raum;
  setze('schildOrt', `${raum}, ${s.offline ? t.offline : t.online}`);
  $('schildPunkt').classList.toggle('aus', !!s.offline);
  if (ausstellung) {
    ausstellung.setzeStatus(s.ampel);
    if (document.body.dataset.ansicht !== 'navia') ausstellung.setzeFarbe(farbe(meine).hex);
  }
  for (const id of ['ersatzHeute', 'ersatzNavia']) $(id).src = `/img/geraet/${document.body.dataset.ansicht === 'navia' && vorschau ? vorschau : meine}.webp`;

  // Notfall: großer Anrufknopf
  const notfall = s.ampel === 'notfall';
  $('notfallAktion').hidden = !notfall;
  const tel = s.seniorTelefon ? 'tel:' + s.seniorTelefon : '#';
  $('anrufen').href = tel;
  $('leisteAnruf').href = tel;

  // Kacheln: reden und Tablette
  const geredet = !!s.zuletztGesprochen;
  const genommen = s.medikament.zustand === 'genommen';
  zeigeWert('kachelGeredet', 'wertGeredet', geredet ? uhr(s.zuletztGesprochen) : t.noch, geredet ? '' : 'offen');
  zeigeWert('kachelTablette', 'wertTablette', genommen ? uhr(s.medikament.zeit) : t.offen, genommen ? '' : s.ampel === 'tablette' ? 'warnung' : 'offen');
  const chips = [{ fertig: geredet }, { fertig: genommen }, { fertig: !notfall }];

  // Ring: drei Teile für reden, Tablette, kein Alarm
  const erledigt = chips.map((c) => c.fertig);
  const umfang = 2 * Math.PI * 50;
  const teil = umfang / 3;
  erledigt.forEach((an, i) => {
    const kreis = $('teil' + (i + 1));
    kreis.style.strokeDashoffset = String(-i * teil);
    kreis.style.strokeDasharray = an ? `${teil - 15} ${umfang}` : `0 ${umfang}`;
    kreis.style.opacity = an ? '1' : '0'; // sonst bleibt bei runden Enden ein Punkt stehen
  });
  const anzahl = erledigt.filter(Boolean).length;
  setze('checkZahl', `${anzahl}/3`);
  setze('checkSatz', notfall ? t.alarmChip : t.checkSatz(anzahl));

  zeigeIdee();

  // Zeitleiste: nur Labels mit Uhrzeit
  $('leer').hidden = s.ereignisse.length > 0;
  $('verlauf').replaceChildren(...s.ereignisse.map((ev) => {
    const li = document.createElement('li');
    li.dataset.art = ev.art;
    const zeit = document.createElement('time');
    zeit.textContent = uhr(ev.zeit);
    const was = document.createElement('span');
    was.textContent = t.ereignis[ev.art] || ev.art;
    li.append(zeit, document.createElement('i'), was);
    return li;
  }));

  if (document.body.dataset.ansicht === 'navia') zeigeDaten();
  ersteAnzeige = false;
}

// Wert in einer Kachel setzen (erledigt, offen oder Warnung)
function zeigeWert(kachel, feld, text, art) {
  const el = $(feld);
  if (el.textContent !== text && !ersteAnzeige) el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'ease-out' });
  el.textContent = text;
  el.className = 'wert ' + art;
  $(kachel).classList.toggle('erledigt', !art);
}

// Das große Wort so groß wie möglich, aber nie breiter als der Platz
function passeWortAn() {
  const wort = $('wort');
  if (!wort.clientWidth) return;
  wort.style.fontSize = '';
  const platz = wort.parentElement.clientWidth;
  let groesse = parseFloat(getComputedStyle(wort).fontSize);
  while (wort.scrollWidth > platz && groesse > 40) { groesse -= 4; wort.style.fontSize = groesse + 'px'; }
}
window.addEventListener('resize', passeWortAn);
document.fonts?.ready.then(passeWortAn);

// Idee für den Anruf, Themen zum Antippen
function zeigeIdee() {
  const ideen = stand.ideen || [stand.idee];
  const aktiv = ideeGewaehlt ?? Math.max(0, ideen.findIndex((i) => i.en === stand.idee.en));
  setze('idee', ideen[aktiv][lang]);
  $('themen').replaceChildren(...ideen.filter((i) => i.thema).map((idee, nr) => {
    const li = document.createElement('li');
    li.textContent = idee.thema[lang];
    li.tabIndex = 0;
    li.setAttribute('role', 'button');
    li.setAttribute('aria-pressed', String(nr === aktiv));
    const waehle = () => {
      ideeGewaehlt = nr;
      $('idee').animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.75,.2,1)' });
      zeigeIdee();
    };
    li.addEventListener('click', waehle);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); waehle(); } });
    return li;
  }));
}

// ---------- Navia: Ausstellungsraum mit Farben ----------
function zeigeFarben() {
  const meine = profil?.farbe || stand?.geraet?.farbe || 'abendpflaume';
  const gewaehlt = vorschau || meine;
  setze('farbTitel', farbName(gewaehlt));
  if (ausstellung) ausstellung.setzeFarbe(farbe(gewaehlt).hex);
  $('ersatzNavia').src = `/img/geraet/${gewaehlt}.webp`;

  $('farben').replaceChildren(...FARBEN.map((f) => {
    const li = document.createElement('li');
    const knopf = document.createElement('button');
    knopf.type = 'button';
    knopf.style.setProperty('--f', f.hex);
    knopf.setAttribute('aria-label', f[lang]);
    knopf.setAttribute('aria-pressed', String(f.id === gewaehlt));
    knopf.addEventListener('click', () => { vorschau = f.id; zeigeFarben(); });
    const merke = document.createElement('small');
    merke.textContent = f.id === meine ? t.deine : '';
    li.append(knopf, merke);
    return li;
  }));

  // Andere Farbe angeschaut: als ihre speichern (zum Einrichten nach dem Kauf)
  let setzen = document.querySelector('.setzen');
  if (!setzen) {
    setzen = document.createElement('button');
    setzen.type = 'button';
    setzen.className = 'haupt setzen';
    $('farben').after(setzen);
    setzen.addEventListener('click', async () => {
      profil = await post('/api/familie/profil', { farbe: vorschau }).catch(() => profil);
      setzen.textContent = t.ihreFarbe;
      setTimeout(zeigeFarben, 900);
    });
  }
  setzen.textContent = t.alsIhre;
  setzen.hidden = gewaehlt === meine;
  zeigeDaten();
}

function zeigeDaten() {
  if (!stand) return;
  const d = t.datenZeilen;
  const med = lang === 'de' ? stand.medikament.name : stand.medikament.nameEn;
  const raum = stand.geraet?.raum === 'Wohnzimmer' || !stand.geraet?.raum ? t.wohnzimmer : stand.geraet.raum;
  const zeilen = [
    [d.status, stand.offline ? t.offline : t.online],
    [d.raum, raum],
    [d.sicherheit, d.sicherheitWert],
    [d.stimme, d.stimmeWert],
    [d.sprache, d.spracheWert],
    [d.erinnerung, `${stand.medikament.uhrzeit}, ${med}`],
  ];
  $('daten').replaceChildren(...zeilen.flatMap(([a, b]) => {
    const dt = document.createElement('dt'); dt.textContent = a;
    const dd = document.createElement('dd'); dd.textContent = b;
    return [dt, dd];
  }));
}

// ---------- Profil ----------
async function ladeProfil() {
  profil = await fetch('/api/familie/profil').then((a) => (a.ok ? a.json() : null)).catch(() => null);
}

async function fuelleProfil() {
  if (!profil) await ladeProfil();
  if (!profil) return;
  for (const feld of $('profilForm').elements) if (feld.name && profil[feld.name] !== undefined) feld.value = profil[feld.name];
}

$('profilForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const daten = Object.fromEntries(new FormData($('profilForm')));
  try {
    profil = await post('/api/familie/profil', daten);
    setze('speichern', t.gespeichert);
    setTimeout(() => setze('speichern', t.speichern), 1600);
  } catch (fehler) {
    setze('speichern', fehler.message);
  }
});

// ---------- 3D-Modell laden (wenn es nicht geht: Foto vom Gerät) ----------
async function baueAusstellung(s) {
  try {
    const modul = await import('/js/navia3d.js');
    ausstellung = modul.erstelleAusstellung($('ausstellungHeute'), { farbe: farbe(s.geraet?.farbe).hex, status: s.ampel });
  } catch {
    ausstellung = null;
    $('ersatzHeute').hidden = false;
    $('ersatzNavia').hidden = false;
  }
}

// Beim ersten Öffnen kommt alles nacheinander herein
function auftritt() {
  const teile = [document.querySelector('#ansichtHeute .kopf'), $('aktualisiert'), $('wort'), $('ausstellungHeute'), $('lageSatz'), document.querySelector('.kacheln'), document.querySelector('.blatt')];
  teile.forEach((el, i) => { el.dataset.auf = ''; el.style.setProperty('--i', i); });
  $('app').classList.add('auftritt');
  setTimeout(() => $('app').classList.remove('auftritt'), 2200);
}

// ---------- Start ----------
function starte() {
  zeige('app');
  vorhangAuf();
  if (!gestartet) { auftritt(); gestartet = true; }
  zeigeAnsicht('heute');
  ladeProfil();
  if (quelle) quelle.close();
  quelle = new EventSource('/api/familie/live');
  quelle.addEventListener('status', async (e) => {
    const s = JSON.parse(e.data);
    if (!ausstellung && $('ersatzHeute').hidden) await baueAusstellung(s);
    zeigeStatus(s);
  });
  quelle.onerror = async () => {
    const ich = await fetch('/api/login/ich').then((a) => a.json()).catch(() => ({ angemeldet: true }));
    if (!ich.angemeldet) { quelle.close(); zeige('login'); }
  };
}

// ---------- Startbild: Schmetterling öffnet sich, dann geht der Vorhang auf ----------
const startbild = spiele($('falter'), { dauer: 1700 }).then(() => new Promise((r) => setTimeout(r, 250)));

function vorhangAuf() {
  $('vorhang').classList.add('weg');
}

fetch('/api/login/ich').then((a) => a.json()).then(async (ich) => {
  await startbild;
  if (ich.angemeldet) return starte();
  // Pitch-Laptop: ohne SMS direkt öffnen, wenn so eingestellt
  if (ich.lokal) { try { await post('/api/login/lokal'); return starte(); } catch { /* weiter zum Login */ } }
  zeige('login');
  vorhangAuf();
}).catch(async () => { await startbild; zeige('login'); vorhangAuf(); });
