// Lautstärke-Ausgleich für leise Stimmen.
// Viele ältere Menschen sprechen leise oder weit weg vom Gerät. Bevor der Ton zu Gradium geht,
// heben wir leise Sprache behutsam an (höchstens sechsfach). Stille und Rauschen werden nicht verstärkt.
// Ton: 16 kHz, 16 Bit, mono (Int16, little endian), wie ihn das Gerät schickt.

const ZIEL = 0.08;        // gewünschte Lautheit der Sprache (RMS, 0 bis 1)
const MAX_FAKTOR = 6;     // nie mehr als sechsfach anheben
const STILLE = 0.006;     // darunter ist es Stille oder Rauschen: Faktor nicht weiter erhöhen
const BLOCK = 320;        // 20 ms bei 16 kHz

// Weiches Begrenzen statt hartem Abschneiden, damit laute Stellen nicht kratzen
function begrenze(x) {
  if (x > 0.9) return 0.9 + 0.1 * Math.tanh((x - 0.9) * 10);
  if (x < -0.9) return -0.9 - 0.1 * Math.tanh((-x - 0.9) * 10);
  return x;
}

function rms(werte, von, bis) {
  let summe = 0;
  for (let i = von; i < bis; i++) summe += werte[i] * werte[i];
  return Math.sqrt(summe / Math.max(1, bis - von)) / 32768;
}

// Für den Live-Strom: merkt sich den Faktor zwischen den Stücken, damit er sanft wandert
function neuerAusgleich() {
  let faktor = 1;
  return {
    verarbeite(puffer) {
      const werte = new Int16Array(puffer.buffer.slice(puffer.byteOffset, puffer.byteOffset + puffer.length - (puffer.length % 2)));
      for (let start = 0; start < werte.length; start += BLOCK) {
        const ende = Math.min(werte.length, start + BLOCK);
        const pegel = rms(werte, start, ende);
        // Nur bei echter Sprache nachregeln: schnell leiser, langsam lauter
        if (pegel > STILLE) {
          const wunsch = Math.max(1, Math.min(MAX_FAKTOR, ZIEL / pegel));
          faktor += (wunsch - faktor) * (wunsch < faktor ? 0.5 : 0.08);
        }
        for (let i = start; i < ende; i++) werte[i] = Math.round(begrenze((werte[i] / 32768) * faktor) * 32767);
      }
      return Buffer.from(werte.buffer);
    },
    faktor: () => faktor,
  };
}

// Für eine ganze WAV-Datei (44 Byte Kopf): ein fester Faktor aus den lauten Stellen
function gleicheWavAus(wav) {
  if (!Buffer.isBuffer(wav) || wav.length < 44 + BLOCK * 2) return wav;
  const kopf = wav.subarray(0, 44);
  const daten = wav.subarray(44);
  const werte = new Int16Array(daten.buffer.slice(daten.byteOffset, daten.byteOffset + daten.length - (daten.length % 2)));
  // Lautheit der Sprache: Mittel der lautesten 30 % der Blöcke
  const pegel = [];
  for (let s = 0; s < werte.length; s += BLOCK) pegel.push(rms(werte, s, Math.min(werte.length, s + BLOCK)));
  pegel.sort((a, b) => b - a);
  const laut = pegel.slice(0, Math.max(1, Math.floor(pegel.length * 0.3)));
  const sprache = laut.reduce((a, b) => a + b, 0) / laut.length;
  if (sprache < STILLE) return wav; // nur Stille: nichts verstärken
  const faktor = Math.max(1, Math.min(MAX_FAKTOR, ZIEL / sprache));
  if (faktor < 1.15) return wav; // laut genug
  for (let i = 0; i < werte.length; i++) werte[i] = Math.round(begrenze((werte[i] / 32768) * faktor) * 32767);
  return Buffer.concat([kopf, Buffer.from(werte.buffer)]);
}

module.exports = { neuerAusgleich, gleicheWavAus };
