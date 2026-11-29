// Netz: kleine Hilfen für Anfragen an die Cloud-Dienste.
// Hier sitzt auch der Schalter "Offline simulieren" für die Demo.

const zustand = { offline: false };

function istOffline() {
  return zustand.offline;
}

function setzeOffline(wert) {
  zustand.offline = Boolean(wert);
}

// Fehler, der klar sagt: Internet ist (simuliert) weg
class OfflineFehler extends Error {
  constructor() {
    super('offline');
    this.offline = true;
  }
}

// fetch mit Zeitlimit. Wirft OfflineFehler, wenn die Demo offline ist.
async function hole(url, optionen = {}, sekunden = 20) {
  if (istOffline()) throw new OfflineFehler();
  try {
    return await fetch(url, { ...optionen, signal: AbortSignal.timeout(sekunden * 1000) });
  } catch (fehler) {
    // Kein Netz oder Zeit abgelaufen: wie offline behandeln
    const neu = new Error('Netzwerkfehler: ' + fehler.message);
    neu.offline = true;
    throw neu;
  }
}

// Fehlertext aus einer Antwort holen, gekürzt (niemals Schlüssel ausgeben)
async function fehlerText(antwort) {
  const text = await antwort.text().catch(() => '');
  return `HTTP ${antwort.status}: ${text.slice(0, 300)}`;
}

// Antworttext lesen, aber höchstens bisBytes groß (Schutz vor riesigen Antworten aus dem Netz)
async function textMitGrenze(antwort, bisBytes = 2 * 1024 * 1024) {
  const laenge = Number(antwort.headers.get('content-length') || 0);
  if (laenge > bisBytes) throw new Error('Antwort zu groß');
  if (!antwort.body) return '';
  const leser = antwort.body.getReader();
  const teile = []; let groesse = 0;
  for (;;) {
    const { done, value } = await leser.read();
    if (done) break;
    groesse += value.length;
    if (groesse > bisBytes) { await leser.cancel(); throw new Error('Antwort zu groß'); }
    teile.push(value);
  }
  return Buffer.concat(teile.map((t) => Buffer.from(t))).toString('utf8');
}

module.exports = { hole, fehlerText, istOffline, setzeOffline, OfflineFehler, textMitGrenze };
