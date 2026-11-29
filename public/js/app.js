// Familien-App für Anna: Anmelden mit SMS-Code (Vonage Verify), dann Mamas Tag live.
// Anna sieht nur Labels mit Uhrzeit, nie Gesprächsinhalte.
// Navia steht als Foto der gestrickten Navia in der Farbe, die die Familie gekauft hat (wie ein Auto in der BMW-App).

import { zeigeAnruf } from '/js/anruf.js';
import { ladeKreis } from '/js/schmetterling.js';

const $ = (id) => document.getElementById(id);
const { t, lang, uhr, FARBEN } = window.Navia;
// Im Pitch-Deck ist das Demo-Handy kleiner als ein echtes: kompakter Kopfbereich (sonst rutscht Navia über HELLO ANNA)
if (new URLSearchParams(location.search).get('demo') === '1') document.body.classList.add('im-demo');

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
setze('tAnrufen', t.anrufen); setze('erledigt', t.erledigt);
setze('tIdee', t.idee); setze('tHeute', t.heute); setze('tPrivat', t.privat); setze('leer', t.leer);
setze('tProfilTitel', t.profilTitel); setze('tProfilText', t.profilText);
setze('lErinnerungen', t.felder.erinnerungen); setze('lHobbys', t.felder.hobbys); setze('lThemen', t.felder.themen); setze('lTabu', t.felder.tabu);
setze('speichern', t.speichern); setze('abmelden', t.abmelden);
$('zuEinstellungen').setAttribute('aria-label', t.a.nEinrichten);
$('leisteAnruf').setAttribute('aria-label', t.anrufen);
$('aNachricht').setAttribute('aria-label', t.a.nachricht);
$('glocke').setAttribute('aria-label', t.a.mitteilungen);
$('tutorialSuche').placeholder = t.a.tutorialsSuchen;
// Alle Elemente mit data-t="a.name" bekommen ihren Text aus gemeinsam.js
for (const el of document.querySelectorAll('[data-t]')) {
  const wert = el.dataset.t.split('.').reduce((o, k) => (o ? o[k] : undefined), t);
  if (typeof wert === 'string') el.textContent = wert;
}
for (const knopf of document.querySelectorAll('.leiste button')) knopf.setAttribute('aria-label', knopf.textContent.trim());
// Farbpunkte im Banner "Neue Farben"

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

// Eigene SVG-Symbole einsetzen, ganz ohne innerHTML: Der Text wird als XML gelesen (dabei läuft nie ein Skript)
// und als fertiges Element eingefügt. Nur für feste Symbole aus diesem Code, nie für Eingaben von außen.
const NS_SVG = 'http://www.w3.org/2000/svg';
function symbol(inhalt, klasse = '') {
  const xml = `<svg xmlns="${NS_SVG}" viewBox="0 0 24 24" aria-hidden="true">${inhalt}</svg>`;
  const svg = document.importNode(new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement, true);
  if (klasse) svg.setAttribute('class', klasse);
  return svg;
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

const ANSICHTEN = { heute: 'ansichtHeute', entdecken: 'ansichtEntdecken', farben: 'ansichtFarben', medizin: 'ansichtMedizin', einrichten: 'ansichtEinrichten', service: 'ansichtService' };

function zeigeAnsicht(name) {
  document.body.dataset.ansicht = name;
  for (const [n, id] of Object.entries(ANSICHTEN)) $(id).hidden = n !== name;
  const leiste = name === 'farben' ? 'heute' : name;
  for (const b of document.querySelectorAll('.leiste button')) b.classList.toggle('aktiv', b.dataset.ziel === leiste);
  // Das 3D-Modell wandert mit in die Ansicht
  // 3D nur noch im Farben-Raum; auf Heute steht das Foto der gestrickten Navia wie im Pitch
  if (ausstellung && name === 'farben') ausstellung.zeigeIn($('ausstellungNavia'));
  if (name === 'farben') { vorschau = profil?.farbe || stand?.geraet?.farbe; modellVorschau = profil?.modell || 'navia'; zeigeFarben(); zeigeModell(); }
  if (name === 'medizin') zeigeMedizin();
  if (name === 'einrichten') fuelleEinrichten();
  if (name === 'service') ladeService();
  window.scrollTo({ top: 0 });
}

for (const b of document.querySelectorAll('.leiste button')) b.addEventListener('click', () => zeigeAnsicht(b.dataset.ziel));
$('zuEinstellungen').addEventListener('click', () => zeigeAnsicht('einrichten'));
$('zuService').addEventListener('click', () => zeigeAnsicht('service'));
$('serviceZurueck').addEventListener('click', () => zeigeAnsicht('einrichten'));
$('farbenZurueck').addEventListener('click', () => zeigeAnsicht('heute'));
$('bannerFarben').addEventListener('click', () => { zeigeAnsicht('service'); setTimeout(() => $('farbRaster').scrollIntoView({ behavior: 'smooth', block: 'center' }), 250); });
$('aNachricht').addEventListener('click', oeffneNachricht);
// Felder auf "Heute"
$('feldStatus').addEventListener('click', () => zeigeAnsicht('service'));
$('feldTabletten').addEventListener('click', () => zeigeAnsicht('medizin'));
$('feldEinrichten').addEventListener('click', () => zeigeAnsicht('einrichten'));
$('zuEntdecken').addEventListener('click', () => zeigeAnsicht('entdecken'));
$('feldAktiv').addEventListener('click', () => zeigeAnsicht('entdecken')); // Ideen stehen jetzt unter Entdecken
// Glocke: die letzten Ereignisse als Blatt
$('glocke').addEventListener('click', () => oeffneBlatt((ziel) => {
  blattKopf(ziel, t.a.mitteilungen);
  const liste = (stand?.ereignisse || []).slice(0, 6);
  if (!liste.length) ziel.append(el('p', 'leer', t.leer));
  else schritte(ziel, liste.map((ev) => `${uhr(ev.zeit)}  ${t.ereignis[ev.art] || ev.art}`));
  ziel.append(knopf(t.a.schliessen, 'leise', schliesseBlatt));
  $('glockePunkt').hidden = true;
}));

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
        if (eintrag.bild) { teil.className = 'kapsel rund'; teil.replaceChildren(symbol(SYMBOLE[eintrag.bild])); }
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
// Symbole für den Verlauf
const VERLAUF_SYMBOL = {
  geredet: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  tablette: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M9.6 8.6l4.8 6.8"/>',
  glocke: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  telefon: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.7A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
  schild: '<path d="M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  alarm: '<path d="M12 3 5 6v5c0 4.5 3 8.5 7 10 4-1.5 7-5.5 7-10V6z"/><path d="M12 8v4M12 16h.01"/>',
};
const SYMBOL_FUER = { geredet: 'geredet', tablette_genommen: 'tablette', tablette_offen: 'tablette', erinnerung: 'glocke', nachfrage: 'glocke', notfall: 'alarm', entwarnung: 'glocke', anna_angerufen: 'telefon', anna_sms: 'telefon', notfall_erledigt: 'schild', ok: 'schild' };

// Tageszeit zu einer Uhrzeit: Vormittag, Nachmittag, Abend
function tageszeit(iso) {
  const h = new Date(iso).getHours();
  return h < 12 ? t.a.vVormittag : h < 18 ? t.a.vNachmittag : t.a.vAbend;
}
function verlaufZeile(ev) {
  if (ev.art === 'geredet') return `${tageszeit(ev.zeit)} · ${t.a.vNichtAufgezeichnet}`;
  return t.a.vInfo[ev.art] || '';
}
function verlaufKarte(art, titel, zeile, zeit) {
  const li = el('li', 'verlauf-karte');
  li.dataset.art = art;
  li.replaceChildren(symbol(VERLAUF_SYMBOL[SYMBOL_FUER[art] || 'glocke']));
  const text = el('span');
  text.append(el('b', '', titel), el('small', '', zeile));
  li.append(text, el('time', '', zeit));
  return li;
}
function zeigeStatus(s) {
  stand = s;
  document.body.dataset.ampel = s.ampel;

  // Gruß wie im Entwurf: "HALLO ANNA" (die Person aus der Familie, die die App nutzt)
  const gruss = $('gruss');
  const neu = t.a.hallo(s.familie || 'Anna');
  if (gruss.dataset.text !== neu.join(' ')) {
    gruss.dataset.text = neu.join(' ');
    gruss.replaceChildren(...neu.map((zeile) => el('span', '', zeile)));
    passeWortAn();
  }
  const meine = s.geraet?.farbe || 'creme';
  const raum = s.geraet?.raum === 'Wohnzimmer' || !s.geraet?.raum ? t.wohnzimmer : s.geraet.raum;
  const letzte = s.ereignisse[0]?.zeit || s.zuletztGesprochen;
  setze('aktualisiert', [s.geraet?.name || s.navia || 'Navia', raum, letzte ? t.a.aktualisiertUm(uhr(letzte)) : ''].filter(Boolean).join(' · '));

  // Satz zur Lage, nur im Notfall sichtbar
  let lage = t.nochNichtGeredet;
  if (s.ampel === 'notfall') lage = t.notfallSatz(uhr(s.notfall.zeit), s.notfall.gemeldet);
  setze('lageSatz', lage);

  if (ausstellung) {
    ausstellung.setzeStatus(s.ampel);
  }
  $('ersatzHeute').src = `/img/geraet-strick/${meine}.webp`;
  $('ersatzNavia').src = `/img/geraet-strick/${document.body.dataset.ansicht === 'farben' && vorschau ? vorschau : meine}.webp`;

  // Notfall: großer Anrufknopf
  const notfall = s.ampel === 'notfall';
  $('notfallAktion').hidden = !notfall;
  const tel = s.seniorTelefon ? 'tel:' + s.seniorTelefon : '#';
  $('anrufen').href = tel;
  $('leisteAnruf').href = tel;
  $('glockePunkt').hidden = !(notfall || s.ampel === 'tablette' || s.ereignisse.length);

  // Feld Status: Verbindung und Ampel
  const hoert = s.praesenz?.zustand === 'hoert';
  setze('statusZeile', s.offline ? t.a.fOffline : hoert ? t.a.fHoert : t.a.fVerbunden);
  setze('statusWort', t.a.fAmpel[s.ampel]);
  $('statusPunkt').className = 'punkt ' + s.ampel;

  // Feld Tabletten: nächste Uhrzeit und wie viele heute genommen
  const liste = s.medizin || [];
  const genommen = liste.filter((m) => m.heute === 'genommen' || m.heute?.zustand === 'genommen').length;
  const naechste = naechsteMedizin();
  setze('tablettenZeile', naechste ? t.a.naechsteUm(naechste.uhrzeit) : t.a.alleGenommen);
  $('tablettenZahl').replaceChildren(String(genommen), el('small', '', '/' + liste.length));
  $('feldTabletten').classList.toggle('warnung', s.ampel === 'tablette');


  zeigeIdee();

  // Verlauf von heute als Karten (wie im Entwurf): Symbol, Label, kurze Zeile, Uhrzeit. Nie Gesprächsinhalte.
  const karten = s.ereignisse.map((ev) => verlaufKarte(ev.art, t.ereignis[ev.art] || ev.art, verlaufZeile(ev), uhr(ev.zeit)));
  const notfallHeute = s.ereignisse.some((ev) => ev.art === 'notfall');
  karten.push(verlaufKarte(notfallHeute ? 'notfall' : 'ok', notfallHeute ? t.a.vNotfall : t.a.vAllesGut, notfallHeute ? t.a.vNotfallText : t.a.vAllesGutText, t.a.vHeute));
  $('verlauf').replaceChildren(...karten);
  $('leer').hidden = true;

  if (document.body.dataset.ansicht === 'farben') zeigeDaten();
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
  const wort = $('gruss');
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
  if (!$('themen')) return; // Block "Idee für den Anruf" ist entfernt
  const ideen = stand.ideen || [stand.idee];
  const aktiv = ideeGewaehlt ?? Math.max(0, ideen.findIndex((i) => i.en === stand.idee.en));
  setze('idee', ideen[aktiv][lang]);
  setze('aktivIdee', ideen[aktiv][lang]);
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
  const meine = profil?.farbe || stand?.geraet?.farbe || 'creme';
  const gewaehlt = vorschau || meine;
  setze('farbTitel', farbName(gewaehlt));
  if (!$('entdeckenWort').childElementCount) $('entdeckenWort').replaceChildren(...t.a.entdeckenWort.map((z) => el('span', '', z)));
  if (ausstellung) ausstellung.setzeFarbe(farbe(gewaehlt).hex);
  $('ersatzNavia').src = `/img/geraet-strick/${gewaehlt}.webp`;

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
    text.append(el('b', '', name.charAt(0).toUpperCase() + name.slice(1)));
    // Details für die Familie: "Ramipril 5 mg · 1 Tablette" und ein Hinweis
    const dosis = [m.staerke, m.anzahl ? t.a.stueck(m.anzahl) : ''].filter(Boolean).join(' · ');
    if (dosis) text.append(el('small', 'med-dosis', dosis));
    const hinweis = lang === 'de' ? m.hinweis : (m.hinweisEn || m.hinweis);
    if (hinweis) text.append(el('small', 'med-hinweis', hinweis));
    text.append(el('small', 'med-zustand', zustand[1]));
    const aktionen = el('span', 'med-aktionen');
    if (zustand[0] !== 'genommen') aktionen.append(knopf(t.a.erinnernJetzt, 'mini-knopf', () => erinnereJetzt(m.id)));
    const bearbeiten = knopf('', 'icon-knopf', () => bearbeiteMedizin(m));
    bearbeiten.setAttribute('aria-label', t.a.bearbeiten);
    bearbeiten.replaceChildren(symbol('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'));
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
    const staerke = el('input', 'sheet-feld'); staerke.type = 'text'; staerke.maxLength = 60; staerke.placeholder = t.a.medStaerkeBeispiel; staerke.value = m?.staerke || '';
    const anzahl = el('select', 'sheet-feld');
    for (const n of ['½', '1', '2', '3', '4']) { const o = el('option', '', t.a.stueck(n)); o.value = n; anzahl.append(o); }
    anzahl.value = m?.anzahl || '1';
    const hinweis = el('input', 'sheet-feld'); hinweis.type = 'text'; hinweis.maxLength = 80; hinweis.placeholder = t.a.medHinweisBeispiel; hinweis.value = m ? (lang === 'de' ? (m.hinweis || '') : (m.hinweisEn || m.hinweis || '')) : '';
    const l3 = el('label', 'sheet-label'); l3.append(el('span', '', t.a.medStaerke), staerke);
    const l4 = el('label', 'sheet-label'); l4.append(el('span', '', t.a.medAnzahl), anzahl);
    const l5 = el('label', 'sheet-label'); l5.append(el('span', '', t.a.medHinweis), hinweis);
    const speichern = knopf(t.speichern, 'haupt breit', () => {
      if (!name.value.trim() || !zeit.value) return name.focus();
      const liste = (profil?.medizin || []).filter((x) => !m || x.id !== m.id);
      const h = hinweis.value.trim();
      const eintrag = {
        id: m?.id || 'm' + Date.now(), uhrzeit: zeit.value,
        name: lang === 'de' ? name.value.trim() : (m?.name || name.value.trim()), nameEn: lang === 'de' ? (m?.nameEn || name.value.trim()) : name.value.trim(),
        staerke: staerke.value.trim(), anzahl: anzahl.value,
        hinweis: lang === 'de' ? h : (m?.hinweis || h), hinweisEn: lang === 'de' ? (m?.hinweisEn || h) : h,
      };
      speichereMedizin([...liste, eintrag], t.a.medGespeichert);
    });
    ziel.append(l1, l3, l4, l2, l5, speichern);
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
// Bilder zu den Karten und Videos (aus dem Pitch, zugeschnitten in /img/entdecken)
const BILD = (name) => `/img/entdecken/${name}.jpg`;
const CHEVRON = '<path d="m9 18 6-6-6-6"/>';
function playZeichen() {
  const span = el('span', 'play');
  span.setAttribute('aria-hidden', 'true');
  span.append(symbol('<path d="M8 5.5v13l10.5-6.5z"/>'));
  return span;
}

// Runde Geschichten: Alltag, Familie, Sicherheit, Service
$('geschichten').replaceChildren(...t.a.geschichten.map((g) => {
  const b = knopf('', 'geschichte', () => {
    if (g.ziel === 'service') return zeigeAnsicht('service');
    const k = t.a.karten.find((x) => x.id === g.karte);
    if (k) oeffneKarte(k);
  });
  const ring = el('span', 'ring');
  const bild = document.createElement('img');
  bild.alt = '';
  bild.src = g.bild ? BILD(g.bild) : '/img/zeichen.png';
  if (!g.bild) ring.classList.add('zeichen');
  ring.append(bild);
  b.append(ring, el('span', 'g-name', g.name));
  return b;
}));

// Für dich empfohlen: große Fotokarten zum Wischen
$('einblicke').replaceChildren(...t.a.karten.map((k) => {
  const b = knopf('', 'empfohlen-karte', () => oeffneKarte(k));
  b.style.backgroundImage = `url(${BILD('karte-' + k.id)})`;
  const titel = el('b', '', k.titel);
  b.append(titel);
  b.append(symbol(CHEVRON));
  return b;
}));

// Tutorials als Videokarten, mit Suche
function zeigeTutorials() {
  const such = $('tutorialSuche').value.trim().toLowerCase();
  const treffer = t.a.tutorials.filter((a) => !such || (a.titel + ' ' + a.schritte.join(' ')).toLowerCase().includes(such));
  $('anleitungen').replaceChildren(...treffer.map((a) => {
    const b = knopf('', 'video-karte', () => oeffneBlatt((ziel) => {
      blattKopf(ziel, a.titel);
      // Kurzes Lernvideo (ohne Ton), danach die Schritte zum Nachlesen
      const film = document.createElement('video');
      film.className = 'tutorial-video';
      film.src = `/video/tutorial-${a.id}.mp4`;
      film.poster = `/video/tutorial-${a.id}.jpg`;
      Object.assign(film, { controls: true, autoplay: true, muted: true, playsInline: true, preload: 'auto' });
      ziel.append(film);
      schritte(ziel, a.schritte);
      ziel.append(knopf(t.a.schliessen, 'leise', schliesseBlatt));
    }));
    b.style.backgroundImage = `url(${BILD('video-' + a.id)})`;
    b.append(playZeichen());
    b.append(el('b', '', a.titel));
    return b;
  }));
  $('sucheLeer').hidden = treffer.length > 0;
  setze('sucheLeer', t.a.keineTreffer);
}
$('tutorialSuche').addEventListener('input', zeigeTutorials);
$('videosFolgen').addEventListener('click', () => toast(t.a.videosBald));
zeigeTutorials();

// ---------- Profilbild: auswählen, rund zuschneiden, oben anzeigen ----------
// Gespeichert nur im Browser dieses Handys (localStorage), nicht auf dem Server.
const FOTO_SCHLUESSEL = 'naviaProfilbild';
const PERSON_SVG = '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>';
function zeigeFoto(daten) {
  for (const ziel of [$('fotoVorschau'), $('zuEinstellungen')]) {
    if (daten) { const bild = document.createElement('img'); bild.src = daten; bild.alt = ''; ziel.replaceChildren(bild); ziel.classList.add('mit-foto'); }
    else { ziel.replaceChildren(symbol(PERSON_SVG)); ziel.classList.remove('mit-foto'); }
  }
  $('fotoWeg').hidden = !daten;
}
let gespeichertesFoto = null;
try { gespeichertesFoto = localStorage.getItem(FOTO_SCHLUESSEL); } catch { /* ohne Speicher */ }
zeigeFoto(gespeichertesFoto);
$('fotoWahl').addEventListener('change', () => {
  const datei = $('fotoWahl').files?.[0];
  if (!datei) return;
  const bild = new Image();
  bild.onload = () => {
    // Quadratisch aus der Mitte schneiden, 256 Pixel reichen für den runden Knopf
    const leinwand = document.createElement('canvas');
    leinwand.width = leinwand.height = 256;
    const seite = Math.min(bild.width, bild.height);
    leinwand.getContext('2d').drawImage(bild, (bild.width - seite) / 2, (bild.height - seite) / 2, seite, seite, 0, 0, 256, 256);
    const daten = leinwand.toDataURL('image/jpeg', 0.85);
    try { localStorage.setItem(FOTO_SCHLUESSEL, daten); } catch { /* bleibt nur bis zum Neuladen */ }
    zeigeFoto(daten);
    toast(t.a.fotoGespeichert);
  };
  // Als data:-Adresse lesen (die Sicherheitsregeln des Servers erlauben keine blob:-Bilder)
  const leser = new FileReader();
  leser.onload = () => { bild.src = leser.result; };
  leser.readAsDataURL(datei);
  $('fotoWahl').value = '';
});
$('fotoWeg').addEventListener('click', () => { try { localStorage.removeItem(FOTO_SCHLUESSEL); } catch { /* egal */ } zeigeFoto(null); });

// ---------- Einrichten: Name, Stimme, Notfallkontakt, Profil ----------
let stimmeGewaehlt = 'warm';
let probe = null;
function zeigeStimmen() {
  $('stimmen').replaceChildren(...Object.entries(t.a.stimmen).map(([id, [name, wer]]) => {
    const karte = el('div', 'stimme karte');
    karte.dataset.gewaehlt = String(id === stimmeGewaehlt);
    const waehlen = knopf('', 'stimme-wahl', () => { stimmeGewaehlt = id; zeigeStimmen(); speichereEinrichten(); });
    waehlen.setAttribute('aria-pressed', String(id === stimmeGewaehlt));
    // Runder Auswahlpunkt links: leer oder Salbei mit Haken
    const punkt = el('i', 'stimme-punkt');
    punkt.replaceChildren(symbol('<path d="m6 12.5 4 4 8-9"/>'));
    const texte = el('span', 'stimme-texte');
    texte.append(el('b', '', name), el('small', '', id === stimmeGewaehlt ? `${t.a.gewaehlt} · ${wer}` : wer));
    waehlen.append(punkt, texte);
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

// Speichert alles aus "Einrichten". Vorher ging das nur mit dem Knopf ganz unten,
// wer ihn übersah, verlor Notfallkontakt und Profil beim Wechsel der Ansicht.
let autoZeit = null;
async function speichereEinrichten(meldung = t.a.autoGespeichert) {
  clearTimeout(autoZeit);
  autoZeit = null;
  const daten = Object.fromEntries(new FormData($('profilForm')));
  Object.assign(daten, { naviaName: $('naviaName').value.trim(), notfallName: $('notfallName').value.trim(), notfallTelefon: $('notfallTelefon').value.trim(), stimme: stimmeGewaehlt });
  try {
    profil = await post('/api/familie/profil', daten);
    if (meldung) toast(meldung);
  } catch (fehler) { toast(fehler.message); }
}
function spaeterSpeichern() { clearTimeout(autoZeit); autoZeit = setTimeout(() => speichereEinrichten(), 900); }
for (const id of ['naviaName', 'notfallName', 'notfallTelefon']) {
  $(id).addEventListener('input', spaeterSpeichern);
  $(id).addEventListener('change', () => speichereEinrichten());
}
$('profilForm').addEventListener('input', spaeterSpeichern);
$('profilForm').addEventListener('change', () => speichereEinrichten());
// Wird die Seite verlassen, solange noch etwas offen ist: sofort speichern
document.addEventListener('visibilitychange', () => { if (document.hidden && autoZeit) speichereEinrichten(null); });
$('speichern').addEventListener('click', () => speichereEinrichten(t.a.gespeichert));

// ---------- Service: Einblicke, Modelle, Farben (einmal aufbauen) ----------
const EINBLICK_SYMBOL = {
  zuhoeren: '<path d="M6 8.5a6 6 0 1 1 12 0c0 3.5-3 4.5-3 7.5a3.5 3.5 0 0 1-6.5 1.8"/><path d="M15 8.5a3 3 0 1 0-6 0"/>',
  medizin: VERLAUF_SYMBOL.tablette, sturz: VERLAUF_SYMBOL.alarm, familie: VERLAUF_SYMBOL.glocke,
};
$('einblickRaster').replaceChildren(...t.a.karten.map((k) => {
  const b = knopf('', 'einblick-karte', () => oeffneKarte(k));
  b.replaceChildren(symbol(EINBLICK_SYMBOL[k.id] || VERLAUF_SYMBOL.glocke));
  b.append(el('b', '', k.titel));
  return b;
}));
$('modellListe').replaceChildren(...['navia'].map((m) => {
  const z = el('div', 'zeile');
  const sp = el('span');
  sp.append(el('b', '', 'Navia'), el('small', '', t.a.modelle[m]));
  z.append(sp);
  return z;
}));
// Die sechs Farben aus dem Pitch: antippen zeigt die gestrickte Navia in dieser Farbe
$('farbRaster').replaceChildren(...FARBEN.map((f) => {
  const b = knopf('', 'farb-feld', () => { zeigeAnsicht('farben'); vorschau = f.id; zeigeFarben(); });
  b.style.setProperty('--f', f.hex);
  b.append(el('i'), el('span', '', f[lang]));
  return b;
}));
$('farbHinweis').addEventListener('click', () => zeigeAnsicht('farben'));

// ---------- Vertrag (Abo) in Service ----------
// Der gewählte Tarif wird nur in diesem Browser gemerkt; es gibt keine echte Zahlung.
const TARIF_SCHLUESSEL = 'naviaTarif';
let tarifId = 'jahr';
try { tarifId = localStorage.getItem(TARIF_SCHLUESSEL) || 'jahr'; } catch { /* Standard */ }
const tarif = () => t.a.plaene.find((p) => p.id === tarifId) || t.a.plaene[0];
function zeigeVertrag() {
  const p = tarif();
  const karte = $('vertragKarte');
  const kopf = el('div', 'vertrag-kopf');
  const name = el('span');
  name.append(el('small', '', t.a.aktuell), el('b', '', p.name));
  const preis = el('span', 'vertrag-preis');
  preis.append(el('b', '', p.preis), el('small', '', t.a.proMonat));
  kopf.append(name, preis);
  const details = el('p', 'vertrag-details', `${t.a.einmalig(p.einmal)} · ${p.laufzeit}`);
  const knoepfe = el('div', 'vertrag-knoepfe');
  knoepfe.append(knopf(t.a.planWechseln, 'haupt', oeffneTarife), knopf(t.a.vertragAnsehen, 'leise', () => oeffneBlatt((ziel) => {
    blattKopf(ziel, t.a.vertragAnsehen);
    schritte(ziel, t.a.vertragPunkte(tarif()));
    ziel.append(knopf(t.a.schliessen, 'leise', schliesseBlatt));
  })));
  karte.replaceChildren(kopf, details, knoepfe);
}
function oeffneTarife() {
  oeffneBlatt((ziel) => {
    blattKopf(ziel, t.a.planWechseln, t.a.geplantePreise);
    const raster = el('div', 'tarif-raster');
    for (const p of t.a.plaene) {
      const b = knopf('', 'tarif-wahl' + (p.id === tarifId ? ' gewaehlt' : '') + (p.empfohlen ? ' empfohlen' : ''), () => {
        tarifId = p.id;
        try { localStorage.setItem(TARIF_SCHLUESSEL, p.id); } catch { /* egal */ }
        zeigeVertrag(); schliesseBlatt(); toast(t.a.planGewechselt);
      });
      if (p.empfohlen) b.append(el('em', 'tarif-band', t.a.empfohlenPlan));
      b.append(el('b', 'tarif-name', p.name));
      const preis = el('span', 'tarif-preis');
      preis.append(el('b', '', p.preis), el('small', '', t.a.proMonat));
      b.append(preis, el('small', 'tarif-info', t.a.einmalig(p.einmal)), el('small', 'tarif-info', p.laufzeit));
      raster.append(b);
    }
    ziel.append(raster);
    ziel.append(knopf(t.a.schliessen, 'leise', schliesseBlatt));
  });
}
zeigeVertrag();

// ---------- Service: echter Zustand ----------
async function ladeService() {
  const s = await fetch('/api/familie/service').then((a) => (a.ok ? a.json() : null)).catch(() => null);
  if (!s) return;
  const ok = s.geraetVerbunden && !s.offline;
  $('servicePunkt').classList.toggle('aus', !ok);
  setze('serviceZustand', !s.geraetVerbunden ? t.a.sNichtVerbunden : s.offline ? t.a.sOffline : t.a.sOnline);
  setze('serviceSeit', t.a.sSeit(uhr(s.gestartet)));
  // Kleine Symbole vor den Zeilen (Linien in Braun wie die übrigen Icons)
  const SYMBOL = {
    modell: '<rect x="5" y="5" width="14" height="14" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
    wlan: '<path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>',
    ton: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
    buch: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    bt: '<path d="m7 7 10 10-5 5V2l5 5L7 17"/>',
  };
  const zeile = (titel, text, beiKlick, rechts, symbolName) => {
    const b = beiKlick ? knopf('', 'zeile', beiKlick) : el('div', 'zeile');
    if (symbolName) b.append(symbol(SYMBOL[symbolName], 'zeile-symbol'));
    const sp = el('span'); sp.append(el('b', '', titel), el('small', '', text));
    b.append(sp);
    if (rechts) b.append(rechts);
    else if (beiKlick) b.append(symbol(CHEVRON));
    return b;
  };
  const wlan = zeile(t.a.wlan, s.internetMs != null ? t.a.wlanGut(s.internetMs) : s.offline ? t.a.wlanWeg : t.a.wlanText, async () => {
    wlan.querySelector('small').textContent = '…';
    const neu = await fetch('/api/familie/service').then((a) => a.json()).catch(() => null);
    wlan.querySelector('small').textContent = neu?.internetMs != null ? t.a.wlanGut(neu.internetMs) : t.a.wlanWeg;
  }, null, 'wlan');
  $('serviceListe').replaceChildren(
    zeile(t.a.modell, s.ollama.modellDa ? t.a.modellAn : t.a.modellAus, null, el('i', 'punkt' + (s.ollama.modellDa ? '' : ' aus')), 'modell'),
    zeile(t.a.bluetooth, s.geraetVerbunden ? t.a.bluetoothAn : t.a.bluetoothAus, null, el('i', 'punkt' + (s.geraetVerbunden ? '' : ' aus')), 'bt'),
    wlan,
    zeile(t.a.testton, t.a.testtonText, async () => { try { await post('/api/familie/testton'); toast(t.a.testtonGesendet); } catch (f) { toast(f.message); } }, null, 'ton'),
    zeile(t.a.anleitung, t.a.anleitungText, () => oeffneBlatt((ziel) => { blattKopf(ziel, t.a.handbuch.titel); schritte(ziel, t.a.handbuch.schritte); ziel.append(knopf(t.a.schliessen, 'leise', schliesseBlatt)); }), null, 'buch'),
    zeile(t.a.version, t.a.versionText(s.version), null, null, 'info'),
  );

}

// ---------- 3D-Modell laden (wenn es nicht geht: Foto vom Gerät) ----------
async function baueAusstellung(s) {
  try {
    const modul = await import('./navia3d.js');
    ausstellung = modul.erstelleAusstellung($('ausstellungNavia'), { farbe: farbe(s.geraet?.farbe).hex, status: s.ampel });
  } catch {
    ausstellung = null;
    $('ersatzNavia').hidden = false;
  }
}

// Beim ersten Öffnen kommt alles nacheinander herein
function auftritt() {
  const teile = [document.querySelector('.kopfleiste'), $('aktualisiert'), $('gruss'), $('ausstellungHeute'), document.querySelector('.felder'), document.querySelector('.blatt')];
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
    $('ersatzNavia').hidden = false; // Foto statt 3D-Modell, auch im Farben-Raum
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

// ---------- Startbild: Navias Blätter öffnen sich und drehen sich als Ladezeichen, bis die App bereit ist ----------
// Statt des alten Bildes zeichnen wir den Schmetterling als SVG (schmetterling.js). Die Größe kommt weiter aus app.css (.falter).
const falterSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
falterSvg.setAttribute('class', 'falter');
falterSvg.id = 'falter';
falterSvg.setAttribute('aria-label', 'Navia');
falterSvg.style.transform = 'none'; // die Verschiebung in app.css galt dem alten Bild, das SVG ist schon mittig
$('falter').replaceWith(falterSvg);
// Im Pitch-Deck (?demo=1) kein Schmetterling: das Handy blendet ruhig aus Creme direkt in die App über
const imDemo = document.body.classList.contains('im-demo');
const lader = imDemo ? null : ladeKreis(falterSvg);
const mindestens = new Promise((weiter) => setTimeout(weiter, imDemo ? 0 : 1500)); // die Blätter sollen sich einmal sichtbar öffnen
async function startbildFertig() {
  await Promise.all([mindestens, document.fonts ? document.fonts.ready : null]);
  if (lader) await lader.fertig();
}

function vorhangAuf() {
  $('falter').style.transform = 'translateY(-9%) scale(.7)';
  $('vorhang').classList.add('weg');
}

fetch('/api/login/ich', { signal: AbortSignal.timeout(8000) }).then((a) => a.json()).then(async (ich) => {
  await startbildFertig();
  if (ich.angemeldet) return starte();
  // Pitch-Laptop: ohne SMS direkt öffnen, wenn so eingestellt
  if (ich.lokal) { try { await post('/api/login/lokal'); return starte(); } catch { /* weiter zum Login */ } }
  zeige('login');
  vorhangAuf();
}).catch(async () => { await startbildFertig(); zeige('login'); vorhangAuf(); });
