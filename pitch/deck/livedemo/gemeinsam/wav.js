// Nimmt Sprache im Browser auf und macht daraus eine WAV-Datei (16 kHz, mono, 16 Bit), die Gradium versteht.
window.NaviaAufnahme = (function () {
  let ctx, quelle, prozessor, stream, teile = [], rate = 48000;
  let lauf = 0; // Nummer des letzten Starts: ein älterer, langsamer Start gibt sein Mikrofon sofort wieder frei
  function aufraeumen() {
    try { if (prozessor) prozessor.disconnect(); if (quelle) quelle.disconnect(); } catch (e) {}
    if (stream) stream.getTracks().forEach(t => t.stop());
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
    stream = null; ctx = null; quelle = null; prozessor = null;
  }
  async function start() {
    aufraeumen(); // eine laufende Aufnahme zuerst sauber beenden, nie zwei Mikrofone gleichzeitig
    const meiner = ++lauf;
    let neu = null;
    try {
      neu = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      // Inzwischen kam ein neuerer Start (oder ein Stopp): dieses Mikrofon gleich wieder schließen
      if (meiner !== lauf) { neu.getTracks().forEach(t => t.stop()); throw new Error('abgelöst'); }
      stream = neu;
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      rate = ctx.sampleRate; teile = [];
      quelle = ctx.createMediaStreamSource(stream);
      prozessor = ctx.createScriptProcessor(4096, 1, 1);
      prozessor.onaudioprocess = e => teile.push(new Float32Array(e.inputBuffer.getChannelData(0)));
      quelle.connect(prozessor); prozessor.connect(ctx.destination);
    } catch (fehler) {
      if (neu && neu !== stream) neu.getTracks().forEach(t => t.stop());
      if (meiner === lauf) aufraeumen();
      throw fehler;
    }
  }
  function lautstaerke() { const t = teile[teile.length - 1]; if (!t) return 0; let s = 0; for (let i = 0; i < t.length; i += 8) s += t[i] * t[i]; return Math.sqrt(s / (t.length / 8)); }
  async function stopp() {
    lauf++; // ein noch laufender Start darf danach kein Mikrofon mehr offen halten
    const r = rate;
    aufraeumen();
    rate = r;
    // zusammenfügen und auf 16 kHz herunterrechnen
    const laenge = teile.reduce((n, t) => n + t.length, 0), alles = new Float32Array(laenge);
    let o = 0; teile.forEach(t => { alles.set(t, o); o += t.length; });
    const ziel = 16000, faktor = rate / ziel, n = Math.floor(alles.length / faktor), pcm = new Int16Array(n);
    for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, alles[Math.floor(i * faktor)])); pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff; }
    const kopf = new DataView(new ArrayBuffer(44));
    const schreib = (p, s) => { for (let i = 0; i < s.length; i++) kopf.setUint8(p + i, s.charCodeAt(i)); };
    schreib(0, 'RIFF'); kopf.setUint32(4, 36 + pcm.length * 2, true); schreib(8, 'WAVE'); schreib(12, 'fmt ');
    kopf.setUint32(16, 16, true); kopf.setUint16(20, 1, true); kopf.setUint16(22, 1, true); kopf.setUint32(24, ziel, true);
    kopf.setUint32(28, ziel * 2, true); kopf.setUint16(32, 2, true); kopf.setUint16(34, 16, true); schreib(36, 'data'); kopf.setUint32(40, pcm.length * 2, true);
    return { blob: new Blob([kopf.buffer, pcm.buffer], { type: 'audio/wav' }), sekunden: n / ziel };
  }
  return { start, stopp, lautstaerke };
})();
