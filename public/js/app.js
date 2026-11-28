// Familien-App für Anna: Anmelden mit SMS-Code (Vonage Verify), dann Mamas Tag live.
// Anna sieht nur Labels mit Uhrzeit, nie Gesprächsinhalte.
// Navia steht als 3D-Modell in der Farbe, die die Familie gekauft hat (wie ein Auto in der BMW-App).

import { spiele } from '/js/schmetterling.js';
import { zeigeAnruf } from '/js/anruf.js';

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

// Englische Stimmen sind jetzt amerikanisch und kommen aus Gradiums Katalog: echte Namen vom Server holen
fetch('/api/status').then((a) => a.json()).then((s) => {
  const n = s.stimmenEn;
  if (!n) return;
  for (const stil of ['warm', 'froh', 'tief']) {
    const [titel, wer] = t.a.stimmen[stil];
    t.a.stimmen[stil] = [titel, `${wer.split(' · ')[0]} · ${n[stil]}`];
  }
  t.datenZeilen.stimmeWert = lang === 'de' ? `Nele (deutsch), ${n.warm} (englisch)` : `Nele (German), ${n.warm} (English)`;
  if ($('stimmen')) zeigeStimmen();
}).catch(() => {});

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
setze('tLoginUnter', t.loginUnter); setze('losGehts', t.losGehts); setze('schonKonto', t.schonKonto);
setze('tNummer', t.deineNummer); setze('tSenden', t.codeSenden); setze('tCode', t.codeAusSms);
setze('tAnmelden', t.anmelden); setze('nochmal', t.andereNummer); setze('tZweiSchritte', t.zweiSchritte);
setze('smsApp', t.nachrichten); setze('smsJetzt', t.jetzt);
setze('tAnrufen', t.anrufen); setze('erledigt', t.erledigt); setze('tCheck', t.checks); setze('checkTitel', t.checkTitel);
setze('tGeredet', t.geredet); setze('tTablette', t.tablettePille);
setze('tIdee', t.idee); setze('tHeute', t.heute); setze('tPrivat', t.privat); setze('leer', t.leer);
setze('tProfilTitel', t.profilTitel); setze('tProfilText', t.profilText);
setze('lErinnerungen', t.felder.erinnerungen); setze('lHobbys', t.felder.hobbys); setze('lThemen', t.felder.themen); setze('lTabu', t.felder.tabu);
setze('speichern', t.speichern); setze('abmelden', t.abmelden);
$('zuEinstellungen').setAttribute('aria-label', t.a.nEinrichten);
$('leisteAnruf').setAttribute('aria-label', t.anrufen);
$('datum').textContent = new Date().toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
// Alle Elemente mit data-t="a.name" bekommen ihren Text aus gemeinsam.js
for (const el of document.querySelectorAll('[data-t]')) {
  const wert = el.dataset.t.split('.').reduce((o, k) => (o ? o[k] : undefined), t);
  if (typeof wert === 'string') el.textContent = wert;
}
for (const knopf of document.querySelectorAll('.leiste-mitte button')) knopf.setAttribute('aria-label', knopf.textContent.trim());
// Farbpunkte im Banner "Neue Farben"
for (const f of FARBEN.slice(1, 5)) { const i = document.createElement('i'); i.style.setProperty('--f', f.hex); $('bannerPunkte').append(i); }

// Kleine Meldung unten (verschwindet von selbst)
let toastUhr = null;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  el.classList.remove('weg');
  clearTimeout(toastUhr);
  toastUhr = setTimeout(() => { el.classList.add('weg'); setTimeout(() => { el.hidden = true; }, 400); }, 2600);
}

// Unteres Blatt öffnen und schließen
function oeffneBlatt(baue) {
  const inhalt = $('sheetInhalt');
  inhalt.replaceChildren();
  baue(inhalt);
  $('schleier').hidden = false;
  $('sheet').hidden = false;
  requestAnimationFrame(() => { $('schleier').classList.add('auf'); $('sheet').classList.add('auf'); });
  setTimeout(() => inhalt.querySelector('input, textarea, button')?.focus(), 350);
}
function schliesseBlatt() {
  $('schleier').classList.remove('auf');
  $('sheet').classList.remove('auf');
  setTimeout(() => { $('schleier').hidden = true; $('sheet').hidden = true; }, 380);
}
$('schleier').addEventListener('click', schliesseBlatt);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('sheet').hidden) schliesseBlatt(); });

// Kleiner Baukasten für Elemente
function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = text;
  return e;
}
function knopf(text, klasse, beiKlick) {
  const b = el('button', klasse, text);
  b.type = 'button';
  b.addEventListener('click', beiKlick);
  return b;
}
function blattKopf(ziel, titel, text) {
  const h = el('h2', 'sheet-titel', titel);
  h.id = 'sheetTitel';
  ziel.append(h);
  if (text) ziel.append(el('p', 'sheet-text', text));
}
function schritte(ziel, liste) {
  const ol = el('ol', 'schritte');
  liste.forEach((s) => ol.append(el('li', '', s)));
  ziel.append(ol);
}

// ---------- Bereiche ----------
function zeige(bereich) {
  document.body.dataset.bereich = bereich; // für die einfarbige Startseite
  $('login').hidden = bereich !== 'login';
  $('app').hidden = bereich !== 'app';
}

const ANSICHTEN = { heute: 'ansichtHeute', entdecken: 'ansichtEntdecken', medizin: 'ansichtMedizin', einrichten: 'ansichtEinrichten', service: 'ansichtService' };

function zeigeAnsicht(name) {
  document.body.dataset.ansicht = name;
  for (const [n, id] of Object.entries(ANSICHTEN)) $(id).hidden = n !== name;
  const leiste = name === 'service' ? 'einrichten' : name;
  for (const b of document.querySelectorAll('.leiste-mitte button')) b.classList.toggle('aktiv', b.dataset.ziel === leiste);
  // Das 3D-Modell wandert mit in die Ansicht
  if (ausstellung && (name === 'heute' || name === 'entdecken')) ausstellung.zeigeIn($(name === 'entdecken' ? 'ausstellungNavia' : 'ausstellungHeute'));
  if (name === 'entdecken') { vorschau = profil?.farbe || stand?.geraet?.farbe; modellVorschau = profil?.modell || 'navia'; zeigeFarben(); zeigeModell(); }
  if (name === 'heute' && ausstellung && stand) { ausstellung.setzeFarbe(farbe(stand.geraet?.farbe).hex); ausstellung.setzeModell?.(stand.geraet?.modell || 'navia'); }
  if (name === 'medizin') zeigeMedizin();
  if (name === 'einrichten') fuelleEinrichten();
  if (name === 'service') ladeService();
  window.scrollTo({ top: 0 });
}

for (const b of document.querySelectorAll('.leiste-mitte button')) b.addEventListener('click', () => zeigeAnsicht(b.dataset.ziel));
$('zuEinstellungen').addEventListener('click', () => zeigeAnsicht('einrichten'));
$('zuService').addEventListener('click', () => zeigeAnsicht('service'));
$('serviceZurueck').addEventListener('click', () => zeigeAnsicht('einrichten'));
$('bannerFarben').addEventListener('click', () => { zeigeAnsicht('entdecken'); setTimeout(() => $('farbTitel').scrollIntoView({ behavior: 'smooth', block: 'center' }), 250); });
$('aNachricht').addEventListener('click', oeffneNachricht);
$('aErinnern').addEventListener('click', () => erinnereJetzt(null));

// ---------- Willkommen: laufende Themen-Kapseln ----------
// Kleine Symbole als Linien, alle in einer Farbe (Dunkelbraun, siehe app.css)
const SYMBOLE = {
  kamera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  zeitung: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2"/><path d="M7.5 9h6M7.5 12.5h6M7.5 16h4"/>',
  blume: '<circle cx="12" cy="9" r="2.2"/><path d="M12 6.8c0-2 1.5-3 2.6-2 1 1-.3 2.8-2.6 3.1M12 6.8c0-2-1.5-3-2.6-2-1 1 .3 2.8 2.6 3.1M14.2 9c2 0 3 1.5 2 2.6-1 1-2.8-.3-3.1-2.6M9.8 9c-2 0-3 1.5-2 2.6 1 1 2.8-.3 3.1-2.6"/><path d="M12 11.2V20M12 16c-1.6-1.8-3.4-2-4.5-1.6M12 17.5c1.4-1.5 3-1.7 4-1.3"/>',
  tasse: '<path d="M5 10h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M16 11.5h1.5a2 2 0 0 1 0 4H16"/><path d="M8.5 4.5c-.6.8.6 1.6 0 2.5M12 4.5c-.6.8.6 1.6 0 2.5"/>',
  radio: '<rect x="3.5" y="8" width="17" height="11" rx="2"/><path d="M7 8l9-4"/><circle cx="15.5" cy="13.5" r="2.5"/><path d="M6.5 12h4M6.5 15h4"/>',
  herz: '<path d="M12 19s-7-4.3-7-9.2A3.8 3.8 0 0 1 12 7.6a3.8 3.8 0 0 1 7 2.2C19 14.7 12 19 12 19z"/>',
};

// Jede Reihe wird doppelt eingefügt, damit das Band ohne Lücke endlos läuft.
function baueKapseln() {
  const ziel = $('kapseln');
  ziel.replaceChildren();
  for (const reihe of t.kapseln) {
    const band = document.createElement('div');
    band.className = 'kapsel-band';
    for (let runde = 0; runde < 2; runde++) {
      for (const eintrag of reihe) {
        const teil = document.createElement('span');
        // "bild" ist ein kleines Symbol im Kreis, sonst ein Thema
        if (eintrag.bild) { teil.className = 'kapsel rund'; teil.innerHTML = `<svg viewBox="0 0 24 24">${SYMBOLE[eintrag.bild]}</svg>`; }
        else { teil.className = eintrag.hell ? 'kapsel hell' : 'kapsel'; teil.textContent = eintrag.text; }
        band.append(teil);
      }
    }
    ziel.append(band);
  }
}
baueKapseln();

// Willkommen zeigen oder zum Nummer-Feld wechseln
function zeigeWillkommen() {
  $('login').classList.remove('formular');
  $('kapseln').hidden = false; $('startKnoepfe').hidden = false;
  $('nummerForm').hidden = true; $('codeForm').hidden = true; $('fuss').hidden = true;
  $('meldung').textContent = '';
}
function zeigeNummerFeld() {
  $('login').classList.add('formular');
  $('kapseln').hidden = true; $('startKnoepfe').hidden = true;
  $('nummerForm').hidden = false; $('fuss').hidden = false;
  $('nummer').focus();
}
$('losGehts').addEventListener('click', zeigeNummerFeld);
$('schonKonto').addEventListener('click', zeigeNummerFeld);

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
  zeigeWillkommen();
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
  setze('schildName', (s.geraet?.name || 'Navia') + ', ' + farbName(meine));
  const raum = s.geraet?.raum === 'Wohnzimmer' || !s.geraet?.raum ? t.wohnzimmer : s.geraet.raum;
  setze('schildOrt', `${raum}, ${s.offline ? t.offline : t.online}`);
  $('schildPunkt').classList.toggle('aus', !!s.offline);
  if (ausstellung) {
    ausstellung.setzeStatus(s.ampel);
    if (document.body.dataset.ansicht !== 'entdecken') { ausstellung.setzeFarbe(farbe(meine).hex); ausstellung.setzeModell?.(s.geraet?.modell || 'navia'); }
  }
  for (const id of ['ersatzHeute', 'ersatzNavia']) $(id).src = `/img/geraet/cord/${document.body.dataset.ansicht === 'entdecken' && vorschau ? vorschau : meine}.webp`;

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

  if (document.body.dataset.ansicht === 'entdecken') zeigeDaten();
  if (document.body.dataset.ansicht === 'medizin') zeigeMedizin();
  zeigePraesenz(s.praesenz);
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
  if (!$('entdeckenWort').childElementCount) $('entdeckenWort').replaceChildren(...t.a.entdeckenWort.map((z) => el('span', '', z)));
  if (ausstellung) ausstellung.setzeFarbe(farbe(gewaehlt).hex);
  $('ersatzNavia').src = `/img/geraet/cord/${gewaehlt}.webp`;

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
      profil = await post('/api/familie/profil', { farbe: vorschau, modell: modellVorschau }).catch(() => profil);
      setzen.textContent = t.ihreFarbe;
      setTimeout(zeigeFarben, 900);
    });
  }
  setzen.textContent = t.alsIhre;
  setzen.hidden = gewaehlt === meine && modellVorschau === (profil?.modell || 'navia');
  zeigeDaten();
}

function zeigeDaten() {
  if (!stand) return;
  const d = t.datenZeilen;
  const naechste = naechsteMedizin();
  const stimme = t.a.stimmen[profil?.stimme || 'warm'];
  const raum = stand.geraet?.raum === 'Wohnzimmer' || !stand.geraet?.raum ? t.wohnzimmer : stand.geraet.raum;
  const zeilen = [
    [d.status, stand.offline ? t.offline : t.online],
    [d.raum, raum],
    [d.sicherheit, d.sicherheitWert],
    [d.stimme, `${stimme[0]} (${stimme[1]})`],
    [d.sprache, d.spracheWert],
    [d.erinnerung, naechste ? `${naechste.uhrzeit}, ${lang === 'de' ? naechste.name : naechste.nameEn}` : '–'],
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

// ---------- Live-Anwesenheit: Mama redet gerade mit Navia ----------
let praesenzUhr = null;
function zeigePraesenz(p) {
  const z = p?.zustand || 'ruhe';
  const aktiv = ['hoert', 'denkt', 'spricht'].includes(z);
  clearTimeout(praesenzUhr);
  if (aktiv) {
    $('praesenzText').textContent = t.a.praesenz[z];
    $('praesenz').hidden = false;
    $('praesenz').dataset.zustand = z;
    ausstellung?.setzeStatus('aktiv');
  } else {
    // kurz stehen lassen, dann ausblenden
    praesenzUhr = setTimeout(() => { $('praesenz').hidden = true; if (stand) ausstellung?.setzeStatus(stand.ampel); }, 2500);
  }
}

// ---------- Nachricht an Mama ----------
function oeffneNachricht() {
  oeffneBlatt((ziel) => {
    blattKopf(ziel, t.a.nachrichtTitel, t.a.nachrichtText);
    const feld = el('textarea', 'sheet-feld');
    feld.rows = 3; feld.maxLength = 240; feld.placeholder = t.a.nachrichtFeld;
    feld.setAttribute('aria-label', t.a.nachrichtFeld);
    const vorschlaege = el('div', 'vorschlaege');
    t.a.nachrichtVorschlaege.forEach((v) => vorschlaege.append(knopf(v, 'vorschlag', () => { feld.value = v; feld.focus(); })));
    const senden = knopf(t.a.senden, 'haupt breit', async () => {
      if (!feld.value.trim()) return feld.focus();
      senden.disabled = true;
      try {
        await post('/api/familie/nachricht', { text: feld.value });
        schliesseBlatt();
        toast(t.a.gesendet);
      } catch (f) { toast(f.message); senden.disabled = false; }
    });
    ziel.append(feld, vorschlaege, senden);
  });
}

async function erinnereJetzt(id) {
  try { await post('/api/familie/erinnern', { id }); toast(t.a.erinnerungGesendet); } catch (f) { toast(f.message); }
}

// ---------- Medizin ----------
function naechsteMedizin() {
  const liste = stand?.medizin || [];
  const jetzt = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
  return liste.find((m) => !m.heute && m.uhrzeit >= jetzt) || liste.find((m) => !m.heute) || null;
}

function zeigeMedizin() {
  const liste = stand?.medizin || profil?.medizin || [];
  const naechste = naechsteMedizin();
  $('medizinListe').replaceChildren(...liste.map((m) => {
    const li = el('li', 'med karte');
    let zustand = ['offen', t.a.offen];
    if (m.heute?.zustand === 'genommen') zustand = ['genommen', t.a.genommenUm(uhr(m.heute.zeit))];
    else if (m.aktiv === 'spaeter') zustand = ['spaeter', t.a.spaeter];
    else if (m.aktiv === 'offen' && stand.medikament.erinnert > 0 && stand.medikament.id === m.id) zustand = ['erinnert', t.a.erinnert];
    else if (naechste && naechste.id === m.id) zustand = ['bald', t.a.bald];
    li.dataset.zustand = zustand[0];
    const zeit = el('b', 'med-zeit', m.uhrzeit);
    const text = el('span', 'med-text');
    const name = lang === 'de' ? m.name : (m.nameEn || m.name);
    text.append(el('b', '', name.charAt(0).toUpperCase() + name.slice(1)), el('small', 'med-zustand', zustand[1]));
    const aktionen = el('span', 'med-aktionen');
    if (zustand[0] !== 'genommen') aktionen.append(knopf(t.a.erinnernJetzt, 'mini-knopf', () => erinnereJetzt(m.id)));
    const bearbeiten = knopf('', 'icon-knopf', () => bearbeiteMedizin(m));
    bearbeiten.setAttribute('aria-label', t.a.bearbeiten);
    bearbeiten.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';
    aktionen.append(bearbeiten);
    li.append(zeit, text, aktionen);
    return li;
  }));
}

async function speichereMedizin(liste, meldung) {
  try {
    profil = await post('/api/familie/profil', { medizin: liste });
    schliesseBlatt();
    toast(meldung);
  } catch (f) { toast(f.message); }
}

function bearbeiteMedizin(m) {
  const neu = !m;
  oeffneBlatt((ziel) => {
    blattKopf(ziel, neu ? t.a.medizinNeu : t.a.bearbeiten);
    const name = el('input', 'sheet-feld'); name.type = 'text'; name.maxLength = 60; name.placeholder = t.a.medName; name.value = m ? (lang === 'de' ? m.name : (m.nameEn || m.name)) : '';
    const zeit = el('input', 'sheet-feld'); zeit.type = 'time'; zeit.value = m?.uhrzeit || '08:00';
    const l1 = el('label', 'sheet-label'); l1.append(el('span', '', t.a.medName), name);
    const l2 = el('label', 'sheet-label'); l2.append(el('span', '', t.a.medUhrzeit), zeit);
    const speichern = knopf(t.speichern, 'haupt breit', () => {
      if (!name.value.trim() || !zeit.value) return name.focus();
      const liste = (profil?.medizin || []).filter((x) => !m || x.id !== m.id);
      const eintrag = { id: m?.id || 'm' + Date.now(), uhrzeit: zeit.value, name: lang === 'de' ? name.value.trim() : (m?.name || name.value.trim()), nameEn: lang === 'de' ? (m?.nameEn || name.value.trim()) : name.value.trim() };
      speichereMedizin([...liste, eintrag], t.a.medGespeichert);
    });
    ziel.append(l1, l2, speichern);
    if (!neu) ziel.append(knopf(t.a.loeschen, 'leise rot', () => speichereMedizin((profil?.medizin || []).filter((x) => x.id !== m.id), t.a.medGeloescht)));
  });
}
$('medizinNeu').addEventListener('click', () => bearbeiteMedizin(null));

// ---------- Entdecken: Modelle, Einblicke, Anleitungen ----------
let modellVorschau = 'navia';
function zeigeModell() {
  for (const b of document.querySelectorAll('#modelle button')) b.setAttribute('aria-selected', String(b.dataset.modell === modellVorschau));
  $('modellText').textContent = t.a.modelle[modellVorschau];
  ausstellung?.setzeModell?.(modellVorschau);
  zeigeFarben();
}
for (const b of document.querySelectorAll('#modelle button')) b.addEventListener('click', () => { modellVorschau = b.dataset.modell; zeigeModell(); });

function oeffneKarte(k) {
  oeffneBlatt((ziel) => {
    blattKopf(ziel, k.titel);
    schritte(ziel, k.text);
    ziel.append(knopf(k.knopf, 'haupt breit', () => {
      schliesseBlatt();
      if (k.ziel === 'nachricht') setTimeout(oeffneNachricht, 400);
      else setTimeout(() => zeigeAnsicht(k.ziel), 300);
    }));
  });
}
$('einblicke').replaceChildren(...t.a.karten.map((k, i) => {
  const b = knopf('', 'einblick', () => oeffneKarte(k));
  b.dataset.nr = String(i);
  b.append(el('small', '', k.kurz), el('b', '', k.titel));
  return b;
}));
$('anleitungen').replaceChildren(...t.a.tutorials.map((a) => {
  const b = knopf('', 'zeile', () => oeffneBlatt((ziel) => { blattKopf(ziel, a.titel); schritte(ziel, a.schritte); ziel.append(knopf(t.a.schliessen, 'leise', schliesseBlatt)); }));
  b.innerHTML = '<span></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
  b.querySelector('span').append(el('b', '', a.titel), el('small', '', a.schritte.length + (lang === 'de' ? ' Schritte' : ' steps')));
  return b;
}));

// ---------- Einrichten: Name, Stimme, Notfallkontakt, Profil ----------
let stimmeGewaehlt = 'warm';
let probe = null;
function zeigeStimmen() {
  $('stimmen').replaceChildren(...Object.entries(t.a.stimmen).map(([id, [name, wer]]) => {
    const karte = el('div', 'stimme karte');
    karte.dataset.gewaehlt = String(id === stimmeGewaehlt);
    const waehlen = knopf('', 'stimme-wahl', () => { stimmeGewaehlt = id; zeigeStimmen(); });
    waehlen.setAttribute('aria-pressed', String(id === stimmeGewaehlt));
    waehlen.append(el('b', '', name), el('small', '', id === stimmeGewaehlt ? `${t.a.gewaehlt} · ${wer}` : wer));
    const hoeren = knopf(t.a.anhoeren, 'mini-knopf hoeren', () => hoereProbe(id, hoeren));
    karte.append(waehlen, hoeren);
    return karte;
  }));
}

async function hoereProbe(stil, knopfEl) {
  if (probe) { probe.pause(); probe = null; }
  speechSynthesis?.cancel();
  knopfEl.textContent = t.a.laeuft;
  const fertig = () => { knopfEl.textContent = t.a.anhoeren; };
  try {
    const antwort = await fetch('/api/familie/stimme-probe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stil, lang }) });
    if (antwort.status === 200) {
      probe = new Audio(URL.createObjectURL(await antwort.blob()));
      probe.onended = fertig;
      await probe.play();
      return;
    }
    // Ohne Gradium: Browser-Stimme, klar gekennzeichnet
    const text = decodeURIComponent(antwort.headers.get('X-Navia-Text') || '');
    toast(t.a.browserStimme);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'de' ? 'de-DE' : 'en-GB';
    u.pitch = stil === 'froh' ? 1.25 : stil === 'tief' ? 0.75 : 1;
    u.rate = stil === 'froh' ? 1.05 : stil === 'tief' ? 0.9 : 0.95;
    u.onend = fertig;
    speechSynthesis.speak(u);
  } catch { fertig(); }
}

async function fuelleEinrichten() {
  if (!profil) await ladeProfil();
  if (!profil) return;
  $('naviaName').value = profil.naviaName || '';
  $('notfallName').value = profil.notfallName || '';
  $('notfallTelefon').value = profil.notfallTelefon || '';
  stimmeGewaehlt = profil.stimme || 'warm';
  zeigeStimmen();
  for (const feld of $('profilForm').elements) if (feld.name && profil[feld.name] !== undefined) feld.value = profil[feld.name];
}

$('speichern').addEventListener('click', async () => {
  const daten = Object.fromEntries(new FormData($('profilForm')));
  Object.assign(daten, { naviaName: $('naviaName').value.trim(), notfallName: $('notfallName').value.trim(), notfallTelefon: $('notfallTelefon').value.trim(), stimme: stimmeGewaehlt });
  try {
    profil = await post('/api/familie/profil', daten);
    toast(t.a.gespeichert);
  } catch (fehler) { toast(fehler.message); }
});

// ---------- Service: echter Zustand ----------
async function ladeService() {
  const s = await fetch('/api/familie/service').then((a) => (a.ok ? a.json() : null)).catch(() => null);
  if (!s) return;
  const ok = s.geraetVerbunden && !s.offline;
  $('servicePunkt').classList.toggle('aus', !ok);
  setze('serviceZustand', !s.geraetVerbunden ? t.a.sNichtVerbunden : s.offline ? t.a.sOffline : t.a.sOnline);
  setze('serviceSeit', t.a.sSeit(uhr(s.gestartet)));
  const zeile = (titel, text, beiKlick, rechts) => {
    const b = beiKlick ? knopf('', 'zeile', beiKlick) : el('div', 'zeile');
    const sp = el('span'); sp.append(el('b', '', titel), el('small', '', text));
    b.append(sp);
    if (rechts) b.append(rechts);
    else if (beiKlick) b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>');
    return b;
  };
  const wlan = zeile(t.a.wlan, s.internetMs != null ? t.a.wlanGut(s.internetMs) : s.offline ? t.a.wlanWeg : t.a.wlanText, async () => {
    wlan.querySelector('small').textContent = '…';
    const neu = await fetch('/api/familie/service').then((a) => a.json()).catch(() => null);
    wlan.querySelector('small').textContent = neu?.internetMs != null ? t.a.wlanGut(neu.internetMs) : t.a.wlanWeg;
  });
  $('serviceListe').replaceChildren(
    zeile(t.a.modell, s.ollama.modellDa ? t.a.modellAn : t.a.modellAus, null, el('i', 'punkt' + (s.ollama.modellDa ? '' : ' aus'))),
    wlan,
    zeile(t.a.testton, t.a.testtonText, async () => { try { await post('/api/familie/testton'); toast(t.a.testtonGesendet); } catch (f) { toast(f.message); } }),
    zeile(t.a.anleitung, t.a.anleitungText, () => oeffneBlatt((ziel) => { blattKopf(ziel, t.a.handbuch.titel); schritte(ziel, t.a.handbuch.schritte); ziel.append(knopf(t.a.schliessen, 'leise', schliesseBlatt)); })),
    zeile(t.a.version, t.a.versionText(s.version)),
  );
  const partner = [['Gradium', s.dienste.gradium], ['Gemini', s.dienste.gemini], ['Tavily', s.dienste.tavily], ['distil labs', s.ollama.modellDa], ['Vonage', s.dienste.vonage], ['ClickHouse', s.dienste.clickhouse]];
  $('partnerListe').replaceChildren(...partner.map(([name, an]) => {
    const li = el('li', an ? 'an' : '');
    li.append(el('b', '', name), el('small', '', an ? t.a.verbunden : t.a.nichtEingerichtet));
    return li;
  }));
}

// ---------- Navia zeigen: Foto im Cordstoff in ihrer Farbe (wie auf dem Gerät-Bildschirm) ----------
// Früher ein 3D-Modell (navia3d.js). Das Foto sieht echter aus; Lichtring und Mini kommen aus dem CSS.
async function baueAusstellung(s) {
  const figuren = document.querySelectorAll('.ausstellung');
  figuren.forEach((f) => f.classList.add('foto'));
  $('ersatzHeute').hidden = false;
  $('ersatzNavia').hidden = false;
  ausstellung = {
    zeigeIn() {},
    setzeFarbe() {}, // das Bild in der richtigen Farbe setzt zeigeStatus bzw. die Farbwahl
    setzeStatus(st) { figuren.forEach((f) => { f.dataset.status = st; }); },
    setzeModell(m) { figuren.forEach((f) => { f.dataset.modell = m === 'mini' ? 'mini' : 'navia'; }); },
  };
  ausstellung.setzeStatus(s.ampel);
  ausstellung.setzeModell(s.geraet?.modell || 'navia');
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
  quelle.addEventListener('praesenz', (e) => zeigePraesenz(JSON.parse(e.data)));
  // Navia ruft Anna an (Demo ohne echte Telefonnummer): das Handy klingelt in der App
  quelle.addEventListener('anruf', (e) => zeigeAnruf(JSON.parse(e.data)));
  quelle.onerror = async () => {
    const ich = await fetch('/api/login/ich').then((a) => a.json()).catch(() => ({ angemeldet: true }));
    if (!ich.angemeldet) { quelle.close(); zeige('login'); }
  };
}

// ---------- Startbild: Schmetterling öffnet sich, dann geht der Vorhang auf ----------
const startbild = spiele($('falter'), { dauer: 2300 }).then(() => new Promise((r) => setTimeout(r, 250)));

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
