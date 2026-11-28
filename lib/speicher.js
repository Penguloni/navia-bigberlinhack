// Speicher: der Status, den die Familie sieht, und Ingrids Profil.
// Wichtig: Gespräche werden NICHT gespeichert. Hier landen nur kurze Labels
// wie "Medikament genommen" oder "heute geredet" (so wie im Pitch versprochen).

const fs = require('fs');
const path = require('path');
const einstellungen = require('./einstellungen');

const ORDNER = path.join(einstellungen.wurzel, 'daten');
const STATUS_DATEI = path.join(ORDNER, 'status.json');
const PROFIL_DATEI = path.join(ORDNER, 'profil.json');

// Ingrids Profil aus dem Pitch (die Familie kann es in der App ändern)
const STANDARD_PROFIL = {
  anrede: `${einstellungen.seniorName}, duzen`,
  erinnerungen: '1972 Hostess bei Olympia in München',
  hobbys: 'Garten mit Tomaten und Rosen, Schlager',
  themen: 'Enkel Paul und sein Fußball',
  tabu: 'Werners Tod. Nur zuhören, wenn sie davon anfängt.',
  medikament: 'Blutdrucktablette',
  medikamentUhrzeit: '09:00',
};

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

module.exports = { holeStatus, aendereStatus, ereignis, holeProfil, speichereProfil, zuruecksetzen, heute };
