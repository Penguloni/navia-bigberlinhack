// ClickHouse: speichert die Status-Zeitleiste (nur Labels und Uhrzeit, nie Gesprächsinhalte).
// Optional. Ohne Zugangsdaten bleibt die Zeitleiste nur im Arbeitsspeicher.

const einstellungen = require('./einstellungen');
const { hole, fehlerText } = require('./netz');

function eingerichtet() {
  return Boolean(einstellungen.clickhouseUrl && einstellungen.clickhouseBenutzer);
}

// Eine SQL-Anfrage über die HTTP-Schnittstelle von ClickHouse.
// Werte nie in den SQL-Text kleben: Platzhalter wie {person:String} im Text, die Werte als Parameter
// (ClickHouse setzt sie selbst sicher ein, param_person=...). So ist keine SQL-Injection möglich.
async function sql(abfrage, koerper = '', parameter = {}) {
  const adresse = new URL(einstellungen.clickhouseUrl.replace(/\/$/, '') + '/');
  adresse.searchParams.set('query', abfrage);
  for (const [name, wert] of Object.entries(parameter)) adresse.searchParams.set('param_' + name, String(wert));
  const url = adresse.toString();
  const antwort = await hole(url, {
    method: 'POST',
    headers: {
      'X-ClickHouse-User': einstellungen.clickhouseBenutzer,
      'X-ClickHouse-Key': einstellungen.clickhousePasswort,
    },
    body: koerper,
  }, 10);
  if (!antwort.ok) throw new Error('ClickHouse: ' + (await fehlerText(antwort)));
  return antwort.text();
}

// Tabelle einmal anlegen
async function vorbereiten() {
  if (!eingerichtet()) return false;
  await sql(`CREATE TABLE IF NOT EXISTS navia_events (
    zeit DateTime64(3, 'Europe/Berlin'),
    person LowCardinality(String),
    art LowCardinality(String),
    wert String
  ) ENGINE = MergeTree ORDER BY (person, zeit)`);
  return true;
}

// Ein Ereignis speichern, z.B. art = 'tablette_genommen'
async function speichere(person, art, wert = '') {
  if (!eingerichtet()) return;
  // Zeit in deutscher Ortszeit, passend zur Spalte (Europe/Berlin)
  const zeit = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Berlin' });
  const zeile = JSON.stringify({ zeit, person, art, wert });
  await sql('INSERT INTO navia_events SETTINGS date_time_input_format = \'best_effort\' FORMAT JSONEachRow', zeile);
}

// Heutige Ereignisse für die Familien-App
async function heute(person) {
  if (!eingerichtet()) return null;
  const text = await sql(
    `SELECT toString(zeit) AS zeit, art, wert FROM navia_events
     WHERE person = {person:String} AND toDate(zeit) = today() ORDER BY zeit DESC LIMIT 20 FORMAT JSONEachRow`,
    '',
    { person },
  );
  return text.trim().split('\n').filter(Boolean).map((z) => JSON.parse(z));
}

module.exports = { eingerichtet, vorbereiten, speichere, heute };
