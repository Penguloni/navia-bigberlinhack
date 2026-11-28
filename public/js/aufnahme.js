// Aufnahme: nimmt Ingrids Stimme auf und macht daraus eine WAV-Datei (16 kHz, mono).
// Gradium versteht WAV. Die Aufnahme stoppt von selbst, wenn sie eine Weile still ist.

window.Aufnahme = (function () {
  let rekorder = null;
  let strom = null;
  let teile = [];
  let pruefer = null;
  let rueckruf = null; // wird einmal aufgerufen, wenn die Aufnahme enden soll
  let ctx = null;

  // Aufnahme beenden lassen (bei Stille oder wenn Ingrid nochmal tippt)
  function beende() {
    clearInterval(pruefer);
    if (ctx) { ctx.close().catch(() => {}); ctx = null; }
    const r = rueckruf;
    rueckruf = null;
    if (r) r();
  }

  // Startet die Aufnahme. beiStille wird aufgerufen, wenn nach dem Sprechen Ruhe ist.
  async function start(beiStille) {
    strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    teile = [];
    rekorder = new MediaRecorder(strom);
    rekorder.ondataavailable = (e) => { if (e.data.size) teile.push(e.data); };
    rekorder.start(250);
    rueckruf = beiStille;

    // Lautstärke messen, um Stille zu erkennen
    ctx = new AudioContext();
    const quelle = ctx.createMediaStreamSource(strom);
    const analyse = ctx.createAnalyser();
    analyse.fftSize = 1024;
    quelle.connect(analyse);
    const werte = new Float32Array(analyse.fftSize);
    let gesprochen = false;
    let stilleSeit = Date.now();
    const beginn = Date.now();

    pruefer = setInterval(() => {
      analyse.getFloatTimeDomainData(werte);
      let summe = 0;
      for (const w of werte) summe += w * w;
      const lautstaerke = Math.sqrt(summe / werte.length);
      if (lautstaerke > 0.02) { gesprochen = true; stilleSeit = Date.now(); }
      const still = Date.now() - stilleSeit;
      // 1,1 s Ruhe nach dem Sprechen, oder 8 s gar nichts, oder 15 s insgesamt
      if ((gesprochen && still > 1100) || (!gesprochen && still > 8000) || Date.now() - beginn > 15000) {
        beende();
      }
    }, 100);
  }

  // Stoppt und liefert die WAV-Datei als Blob
  function stopp() {
    clearInterval(pruefer);
    return new Promise((fertig) => {
      if (!rekorder || rekorder.state === 'inactive') return fertig(null);
      rekorder.onstop = async () => {
        strom.getTracks().forEach((t) => t.stop());
        const roh = new Blob(teile, { type: rekorder.mimeType });
        try { fertig(await zuWav(roh)); } catch { fertig(null); }
      };
      rekorder.stop();
    });
  }

  // Beliebige Aufnahme (webm/ogg) -> WAV 16 kHz mono 16 Bit
  async function zuWav(blob) {
    const daten = await blob.arrayBuffer();
    const ctx = new AudioContext();
    const audio = await ctx.decodeAudioData(daten);
    ctx.close();
    const rate = 16000;
    const offline = new OfflineAudioContext(1, Math.ceil(audio.duration * rate), rate);
    const quelle = offline.createBufferSource();
    quelle.buffer = audio;
    quelle.connect(offline.destination);
    quelle.start();
    const fertig = await offline.startRendering();
    const pcm = fertig.getChannelData(0);

    const puffer = new ArrayBuffer(44 + pcm.length * 2);
    const v = new DataView(puffer);
    const schreibe = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    schreibe(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); schreibe(8, 'WAVE');
    schreibe(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    schreibe(36, 'data'); v.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) {
      const s = Math.max(-1, Math.min(1, pcm[i]));
      v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([puffer], { type: 'audio/wav' });
  }

  return { start, stopp, beende };
})();
