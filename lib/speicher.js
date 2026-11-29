// Speicher: der Status, den die Familie sieht, und Ingrids Profil.
// Wichtig: Gespräche werden NICHT gespeichert. Hier landen nur kurze Labels
// wie "Medikament genommen" oder "heute geredet" (so wie im Pitch versprochen).

const fs = require('fs');
const path = require('path');
const einstellungen = require('./einstellungen');

const ORDNER = path.join(einstellungen.wurzel, einstellungen.datenOrdner);
const STATUS_DATEI = path.join(ORDNER, 'status.json');
const PROFIL_DATEI = path.join(ORDNER, 'profil.json');

// Ingrids Profil: Grundlage ist das vorab geschriebene Familienprofil (material/familienprofil.json)
function profilAusMaterial() {
  try {
    const m = JSON.parse(fs.readFileSync(path.join(einstellungen.wurzel, 'material', 'familienprofil.json'), 'utf8'));
    const med = (m.medikamente && m.medikamente[0]) || {};
    return {
      anrede: m.seniorin.anrede === 'du' ? 'duzen' : 'siezen',
      alter: String(m.seniorin.alter || ''),
      wohnort: m.seniorin.wohnort || 'Berlin',
      familieWohnort: m.familie.wohnort || '',
      erinnerungen: (m.erinnerungen || []).join('; '),
      hobbys: (m.hobbys || []).join('; '),
      themen: (m.themen || []).join('; '),
      tabu: (m.lieber_nicht || []).join('; '),
      medikament: med.name || 'Abendtablette',
      medikamentUhrzeit: med.uhrzeit || '18:00',
    };
  } catch {
    return {};
  }
}

const STANDARD_PROFIL = {
  anrede: 'duzen',
  alter: '81',
  wohnort: 'Berlin',
  familieWohnort: 'München',
  erinnerungen: 'War 1972 Hostess bei den Olympischen Spielen in München',
  hobbys: 'Garten mit Tomaten und Rosen; Schlager; Kreuzworträtsel',
  themen: 'Enkel Paul und sein Fußball; Was es Neues in Berlin gibt',
  tabu: 'Den Tod ihres Mannes Werner nie selbst ansprechen',
  medikament: 'Abendtablette',
  medikamentEn: 'evening pill',
  medikamentUhrzeit: '18:00',
  farbe: 'creme', // welche Farbe die Familie gekauft hat (Demo: Creme, Wunsch von Elina)
  raum: 'Wohnzimmer', // wo Navia steht
  modell: 'navia', // navia oder mini
  naviaName: '', // eigener Name für Navia (leer = "Navia")
  stimme: 'warm', // warm, froh oder tief
  notfallName: '', // wen Navia im Notfall anruft (leer = Anna aus schluessel.txt)
  notfallTelefon: '',
  ...profilAusMaterial(),
};

// Medizin: Liste mit Uhrzeiten. Am Anfang nur die Abendtablette aus dem Familienprofil.
STANDARD_PROFIL.medizin = [{
  id: 'm1', name: STANDARD_PROFIL.medikament, nameEn: STANDARD_PROFIL.medikamentEn, uhrzeit: STANDARD_PROFIL.medikamentUhrzeit,
  staerke: 'Ramipril 5 mg', anzahl: '1', hinweis: 'Mit einem Glas Wasser, nach dem Abendessen', hinweisEn: 'With a glass of water, after dinner',
}];

// Test mit einer echten Person: nichts aus Ingrids Geschichte, keine Tabletten-Erinnerungen
if (einstellungen.omaTest) {
  Object.assign(STANDARD_PROFIL, {
    anrede: einstellungen.gastAnrede === 'duzen' ? 'duzen' : 'siezen', alter: '', wohnort: einstellungen.gastWohnort, familieWohnort: '',
    erinnerungen: '', hobbys: '', themen: '', tabu: '', medikament: '', medikamentEn: '', medizin: [],
  });
}

// Die sechs Farben, die es von Navia gibt
const FARBEN = ['abendpflaume', 'burgunder', 'waldsamt', 'tiefsee', 'mitternacht', 'creme'];
const STIMMEN = ['warm', 'froh', 'tief'];

// Ideen für Annas Anruf heute, aus dem Profil (nie aus Gesprächen). Jeden Tag eine andere.
const IDEEN = [
  { thema: { en: 'Her garden', de: 'Ihr Garten' }, en: 'Ask Mum about the tomatoes in her garden.', de: 'Frag Mama nach den Tomaten in ihrem Garten.' },
  { thema: { en: 'Crossword', de: 'Kreuzworträtsel' }, en: 'Ask her which crossword word she was stuck on today.', de: 'Frag sie, bei welchem Wort sie heute im Kreuzworträtsel hängen geblieben ist.' },
  { thema: { en: 'Berlin news', de: 'Neues aus Berlin' }, en: "Ask her what's new in Berlin this week.", de: 'Frag sie, was es diese Woche Neues in Berlin gibt.' },
  { thema: { en: "Paul's football", de: 'Pauls Fußball' }, en: "Tell her how Paul's football match went.", de: 'Erzähl ihr, wie Pauls Fußballspiel gelaufen ist.' },
  { thema: { en: 'Schlager', de: 'Schlager' }, en: 'Ask which Schlager song she heard on the radio today.', de: 'Frag sie, welchen Schlager sie heute im Radio gehört hat.' },
];

function alleIdeen() {
  return IDEEN;
}

function ideeHeute() {
  const tag = Math.floor(Date.now() / 86400000);
  return IDEEN[tag % IDEEN.length];
}

function heute() {
  // Datum in deutscher Zeit, z.B. 2026-11-28
  return new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
}

function leererStatus() {
  return {
    datum: heute(),
    medikament: { id: null, zustand: 'offen', zeit: null, erinnert: 0, familieInformiert: false }, // das Medikament, an das Navia gerade erinnert
    medizinHeute: {}, // pro Medikament: { zustand: 'genommen', zeit }
    zuletztGesprochen: null,
    notfall: null, // { zeit, gemeldet: true/false }
    ereignisse: [], // nur Labels, kein Gesprächsinhalt
    anstoss: null, // Gesprächsanstoß der Familie
  };
}

function lies(datei, standard) {
  try {
    return JSON.parse(fs.readFileSync(datei, 'utf8'));
  } catch {
    return standard;
  }
}

function schreib(datei, daten) {
  fs.mkdirSync(ORDNER, { recursive: true });
  fs.writeFileSync(datei, JSON.stringify(daten, null, 2));
}

let status = lies(STATUS_DATEI, leererStatus());
let profil = { ...STANDARD_PROFIL, ...lies(PROFIL_DATEI, {}) };

// Neuer Tag: Medikament wieder auf "offen" setzen
function tagesWechsel() {
  if (status.datum !== heute()) {
    const alterAnstoss = status.anstoss;
    // Ein offener Notfall darf um Mitternacht nicht verschwinden, auch nicht, wenn er noch auf Netz wartet
    const offenerNotfall = status.notfall;
    status = leererStatus();
    status.anstoss = alterAnstoss;
    if (offenerNotfall) status.notfall = offenerNotfall;
    schreib(STATUS_DATEI, status);
  }
}

function holeStatus() {
  tagesWechsel();
  return status;
}

function aendereStatus(aenderung) {
  tagesWechsel();
  aenderung(status);
  status.ereignisse = status.ereignisse.slice(-50); // Liste kurz halten
  schreib(STATUS_DATEI, status);
  return status;
}

function ereignis(art, text) {
  return aendereStatus((s) => {
    s.ereignisse.push({ zeit: new Date().toISOString(), art, text });
  });
}

function holeProfil() {
  return profil;
}

function speichereProfil(neu) {
  // Nur bekannte Felder übernehmen, jeweils als kurzer Text
  for (const feld of Object.keys(STANDARD_PROFIL)) {
    if (typeof neu[feld] === 'string') profil[feld] = neu[feld].slice(0, 300);
  }
  // Medizin-Liste prüfen: Name und Uhrzeit (HH:MM), höchstens 12 Einträge
  if (Array.isArray(neu.medizin)) {
    profil.medizin = neu.medizin
      .filter((m) => m && typeof m.name === 'string' && m.name.trim() && /^\d{2}:\d{2}$/.test(m.uhrzeit))
      .slice(0, 12)
      .map((m, i) => ({
        id: String(m.id || 'm' + Date.now() + i).slice(0, 40), name: m.name.trim().slice(0, 60), nameEn: String(m.nameEn || m.name).trim().slice(0, 60), uhrzeit: m.uhrzeit,
        // Details nur für die Familie in der App (Navia selbst nennt nie Dosierungen)
        staerke: String(m.staerke || '').trim().slice(0, 60),
        anzahl: ['½', '1', '2', '3', '4'].includes(String(m.anzahl)) ? String(m.anzahl) : '1',
        hinweis: String(m.hinweis || '').trim().slice(0, 80), hinweisEn: String(m.hinweisEn || m.hinweis || '').trim().slice(0, 80),
      }))
      .sort((a, b) => a.uhrzeit.localeCompare(b.uhrzeit));
  }
  if (!Array.isArray(profil.medizin)) profil.medizin = STANDARD_PROFIL.medizin;
  if (!/^\d{2}:\d{2}$/.test(profil.medikamentUhrzeit)) profil.medikamentUhrzeit = STANDARD_PROFIL.medikamentUhrzeit;
  if (!FARBEN.includes(profil.farbe)) profil.farbe = STANDARD_PROFIL.farbe;
  if (!STIMMEN.includes(profil.stimme)) profil.stimme = STANDARD_PROFIL.stimme;
  if (!['navia', 'mini'].includes(profil.modell)) profil.modell = 'navia';
  profil.notfallTelefon = profil.notfallTelefon.replace(/[^\d+ ]/g, '').slice(0, 20);
  schreib(PROFIL_DATEI, profil);
  return profil;
}

function zuruecksetzen() {
  status = leererStatus();
  schreib(STATUS_DATEI, status);
  return status;
}

module.exports = { alleIdeen, holeStatus, aendereStatus, ereignis, holeProfil, speichereProfil, zuruecksetzen, heute, ideeHeute };
