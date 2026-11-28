// Läuft im Audio-Thread des Browsers: nimmt das Mikrofon, rechnet auf 16 kHz herunter
// (Mittelwert über die Zwischenwerte, damit es nicht klirrt) und schickt alle 20 ms
// ein Stück Ton (16 Bit) plus die Lautstärke an die Seite.

class PcmSammler extends AudioWorkletProcessor {
  constructor() {
    super();
    this.schritt = sampleRate / 16000; // so viele Eingangswerte ergeben einen 16-kHz-Wert
    this.phase = 0;
    this.akku = 0;
    this.zaehler = 0;
    this.puffer = new Int16Array(320); // 320 Werte = 20 ms
    this.n = 0;
    this.quadratSumme = 0;
    this.quadratAnzahl = 0;
  }

  process(eingaenge) {
    const kanal = eingaenge[0] && eingaenge[0][0];
    if (!kanal) return true;
    for (let i = 0; i < kanal.length; i++) {
      const x = kanal[i];
      this.quadratSumme += x * x;
      this.quadratAnzahl++;
      this.akku += x;
      this.zaehler++;
      this.phase += 1;
      if (this.phase >= this.schritt) {
        this.phase -= this.schritt;
        const v = Math.max(-1, Math.min(1, this.akku / this.zaehler));
        this.akku = 0;
        this.zaehler = 0;
        this.puffer[this.n++] = v < 0 ? v * 0x8000 : v * 0x7fff;
        if (this.n === this.puffer.length) {
          const pegel = Math.sqrt(this.quadratSumme / Math.max(1, this.quadratAnzahl));
          this.port.postMessage({ pcm: this.puffer, pegel }, [this.puffer.buffer]);
          this.puffer = new Int16Array(320);
          this.n = 0;
          this.quadratSumme = 0;
          this.quadratAnzahl = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('pcm-sammler', PcmSammler);
