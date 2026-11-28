// Speicher: der Status, den die Familie sieht, und Ingrids Profil.
// Wichtig: Gespräche werden NICHT gespeichert. Hier landen nur kurze Labels
// wie "Medikament genommen" oder "heute geredet" (so wie im Pitch versprochen).

const fs = require('fs');
const path = require('path');
const einstellungen = require('./einstellungen');

const ORDNER = path.join(einstellungen.wurzel, 'daten');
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
  ...profilAusMaterial(),
};

// Ideen für Annas Anruf heute, aus dem Profil (nie aus Gesprächen). Jeden Tag eine andere.
const IDEEN = [
  { en: 'Ask Mum about the tomatoes in her garden.', de: 'Frag Mama nach den Tomaten in ihrem Garten.' },
  { en: 'Ask her about the 1972 Olympics in Munich.', de: 'Frag sie nach den Olympischen Spielen 1972 in München.' },
  { en: "Tell her how Paul's football match went.", de: 'Erzähl ihr, wie Pauls Fußballspiel gelaufen ist.' },
  { en: 'Ask which Schlager song she heard on the radio today.', de: 'Frag sie, welchen Schlager sie heute im Radio gehört hat.' },
];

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
    medikament: { zustand: 'offen', zeit: null, erinnert: 0, familieInformiert: false },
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
    status = leererStatus();
    status.anstoss = alterAnstoss;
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
  if (!/^\d{2}:\d{2}$/.test(profil.medikamentUhrzeit)) profil.medikamentUhrzeit = STANDARD_PROFIL.medikamentUhrzeit;
  schreib(PROFIL_DATEI, profil);
  return profil;
}

function zuruecksetzen() {
  status = leererStatus();
  schreib(STATUS_DATEI, status);
  return status;
}

module.exports = { holeStatus, aendereStatus, ereignis, holeProfil, speichereProfil, zuruecksetzen, heute, ideeHeute };
