// ai-coustics: säubert den Ton vom Mikrofon, bevor er zur Spracherkennung (Gradium) geht.
// Fernseher, Küchengeräusche, andere Stimmen im Raum werden leiser, Ingrids Stimme bleibt.
// Modell "quail-vf" (voice focus): hebt die Stimme direkt vor dem Gerät hervor, auch gegen Fernseh-Gerede.
// Ton: 16 kHz, mono, in Blöcken von 20 ms (320 Werte), genau wie er vom Gerät kommt.
//
// Ohne Paket (@ai-coustics/aic-sdk) oder ohne Schlüssel (AIC_SDK_LICENSE in schluessel.txt) läuft alles wie vorher.

const path = require('path');
const einstellungen = require('./einstellungen');

const RATE = 16000;
const BLOCK = 320; // 20 ms
let sdk = null;
let modell = null;
let zustand = { aktiv: false, grund: 'noch nicht geladen' };

function ladeSdk() {
  if (sdk) return sdk;
  try { sdk = require('@ai-coustics/aic-sdk'); } catch { sdk = null; }
  return sdk;
}

// Beim Start einmal aufrufen: Modell holen (beim ersten Mal Download, danach aus dem Ordner modell/aic)
async function vorbereiten() {
  if (!einstellungen.aicSchluessel) { zustand = { aktiv: false, grund: 'kein AIC_SDK_LICENSE in schluessel.txt' }; return zustand; }
  if (!ladeSdk()) { zustand = { aktiv: false, grund: 'Paket fehlt (AI-COUSTICS INSTALLIEREN.bat)' }; return zustand; }
  try {
    const ordner = path.join(einstellungen.wurzel, 'modell', 'aic');
    const pfad = await sdk.Model.download(einstellungen.aicModell, ordner);
    modell = sdk.Model.fromFile(pfad);
    // Probelauf: ein Block Stille, damit Fehler (z.B. Schlüssel) sofort beim Start auffallen
    const probe = neuerFilter();
    probe.verarbeite(Buffer.alloc(BLOCK * 2));
    zustand = { aktiv: true, grund: einstellungen.aicModell };
  } catch (f) {
    modell = null;
    zustand = { aktiv: false, grund: f.message };
  }
  return zustand;
}

// Ein Filter pro Gespräch (er merkt sich den Ton davor, darum nicht teilen)
// verarbeite(buffer mit 16-Bit-Werten) -> Buffer mit gesäubertem Ton (gleiche Länge, Rest wartet auf den nächsten Aufruf)
function neuerFilter() {
  if (!modell) return null;
  const processor = new sdk.Processor(modell, einstellungen.aicSchluessel);
  processor.initialize(RATE, BLOCK);
  try {
    const kontext = processor.getContext();
    if (sdk.ProcessorParameter && kontext) kontext.setParameter(sdk.ProcessorParameter.EnhancementLevel, einstellungen.aicStaerke);
  } catch { /* Standardstärke */ }
  let rest = new Int16Array(0);
  const block = new Float32Array(BLOCK);
  return {
    verarbeite(puffer) {
      const neu = new Int16Array(puffer.buffer.slice(puffer.byteOffset, puffer.byteOffset + puffer.length - (puffer.length % 2)));
      const alles = new Int16Array(rest.length + neu.length);
      alles.set(rest); alles.set(neu, rest.length);
      const fertig = Math.floor(alles.length / BLOCK) * BLOCK;
      const aus = new Int16Array(fertig);
      for (let o = 0; o < fertig; o += BLOCK) {
        for (let i = 0; i < BLOCK; i++) block[i] = alles[o + i] / 32768;
        processor.process(block); // säubert den Block an Ort und Stelle
        for (let i = 0; i < BLOCK; i++) aus[o + i] = Math.max(-32768, Math.min(32767, Math.round(block[i] * 32767)));
      }
      rest = alles.slice(fertig);
      return Buffer.from(aus.buffer);
    },
  };
}

// Ganze WAV-Datei säubern (für den Prüfstand und die Erkennung ohne Live-Verbindung)
function saeubereWav(wav) {
  const filter = neuerFilter();
  if (!filter || wav.length <= 44) return wav;
  const kopf = wav.subarray(0, 44);
  const ton = filter.verarbeite(Buffer.from(wav.subarray(44)));
  const neu = Buffer.concat([Buffer.from(kopf), ton]);
  neu.writeUInt32LE(36 + ton.length, 4);
  neu.writeUInt32LE(ton.length, 40);
  return neu;
}

module.exports = { vorbereiten, neuerFilter, saeubereWav, aktiv: () => zustand.aktiv, zustand: () => zustand };
