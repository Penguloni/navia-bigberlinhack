// ClickHouse: speichert die Status-Zeitleiste (nur Labels und Uhrzeit, nie Gesprächsinhalte).
// Optional. Ohne Zugangsdaten bleibt die Zeitleiste nur im Arbeitsspeicher.

const einstellungen = require('./einstellungen');
const { hole, fehlerText } = require('./netz');

function eingerichtet() {
  return Boolean(einstellungen.clickhouseUrl && einstellungen.clickhouseBenutzer);
}

// Eine SQL-Anfrage über die HTTP-Schnittstelle von ClickHouse
async function sql(abfrage, koerper = '') {
  const url = `${einstellungen.clickhouseUrl.replace(/\/$/, '')}/?query=${encodeURIComponent(abfrage)}`;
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
     WHERE person = {person:String} AND toDate(zeit) = today() ORDER BY zeit DESC LIMIT 20 FORMAT JSONEachRow`.replace('{person:String}', `'${person.replace(/'/g, '')}'`)
  );
  return text.trim().split('\n').filter(Boolean).map((z) => JSON.parse(z));
}

module.exports = { eingerichtet, vorbereiten, speichere, heute };
