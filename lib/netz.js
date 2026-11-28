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

module.exports = { hole, fehlerText, istOffline, setzeOffline, OfflineFehler };
