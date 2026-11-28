// Mikrofon für das Gerät: bleibt während eines Gesprächs offen (kein neues Nachfragen bei jedem Satz).
// Liefert Ton als 16 kHz, 16 Bit, mono. Kann
//   - einen Satz aufnehmen, der bei Stille von selbst endet (satz),
//   - Ton schon während des Sprechens in Stücken weitergeben (für die Live-Erkennung),
//   - beim Vorlesen merken, ob jemand wirklich reinredet (wacheUnterbrechung).

window.Aufnahme = (function () {
  const RATE = 16000;
  let strom = null;
  let ctx = null;
  let knoten = null;
  let quelle = null;
  let pegelJetzt = 0;
  let rauschen = 0.01; // Grundrauschen im Raum, passt sich langsam an

  // Die letzten 0,7 Sekunden merken: Redet Ingrid Navia ins Wort, fehlt so der Anfang nicht
  const vorlauf = [];
  let vorlaufLaenge = 0;
  const VORLAUF_MAX = RATE * 0.7;

  const zuhoerer = new Set(); // bekommen jedes 20-ms-Stück (Aufnahme, Unterbrechen)

  async function oeffne() {
    if (strom) return;
    strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    ctx = new AudioContext();
    await ctx.audioWorklet.addModule('/js/pcm-worklet.js');
    quelle = ctx.createMediaStreamSource(strom);
    knoten = new AudioWorkletNode(ctx, 'pcm-sammler');
    knoten.port.onmessage = (e) => stueck(e.data.pcm, e.data.pegel);
    quelle.connect(knoten);
  }

  function schliesse() {
    zuhoerer.clear();
    if (quelle) quelle.disconnect();
    if (knoten) knoten.port.onmessage = null;
    if (ctx) ctx.close().catch(() => {});
    if (strom) strom.getTracks().forEach((t) => t.stop());
    strom = ctx = knoten = quelle = null;
    vorlauf.length = 0;
    vorlaufLaenge = 0;
  }

  function stueck(pcm, pegel) {
    pegelJetzt = pegel;
    // Grundrauschen: nur in leisen Momenten nachführen
    if (pegel < rauschen * 2) rauschen = rauschen * 0.97 + pegel * 0.03;
    vorlauf.push(pcm);
    vorlaufLaenge += pcm.length;
    while (vorlaufLaenge > VORLAUF_MAX) vorlaufLaenge -= vorlauf.shift().length;
    for (const f of [...zuhoerer]) f(pcm, pegel);
  }

  // Ab wann gilt etwas als Sprache? Mindestens 0,02, und deutlich über dem Grundrauschen
  const sprachSchwelle = () => Math.max(0.02, rauschen * 3);

  // Einen Satz aufnehmen. Endet nach 1,1 s Ruhe, nach 8 s ohne Sprache (dann null) oder nach 20 s.
  // mitVorlauf: die letzten 0,7 s vor dem Start mitnehmen (nach dem Reinreden)
  // beiStueck(pcm): bekommt den Ton sofort, z.B. für die Live-Erkennung
  function satz({ mitVorlauf = false, beiStueck = null } = {}) {
    const teile = mitVorlauf ? [...vorlauf] : [];
    if (beiStueck) teile.forEach((t) => beiStueck(t));
    let gesprochenMs = mitVorlauf ? 300 : 0;
    let stilleMs = 0;
    let gesamtMs = 0;
    let fertigMelden;
    const fertig = new Promise((r) => { fertigMelden = r; });

    function ende(mitTon) {
      zuhoerer.delete(hoere);
      if (!mitTon || gesprochenMs < 250) return fertigMelden(null);
      const laenge = teile.reduce((s, t) => s + t.length, 0);
      const alles = new Int16Array(laenge);
      let o = 0;
      for (const t of teile) { alles.set(t, o); o += t.length; }
      fertigMelden(alles);
    }

    function hoere(pcm, pegel) {
      teile.push(pcm);
      if (beiStueck) beiStueck(pcm);
      gesamtMs += 20;
      if (pegel > sprachSchwelle()) { gesprochenMs += 20; stilleMs = 0; } else { stilleMs += 20; }
      const gesprochen = gesprochenMs >= 150;
      if (gesprochen && stilleMs > 1100) ende(true);
      else if (!gesprochen && gesamtMs > 8000) ende(false);
      else if (gesamtMs > 20000) ende(true);
    }
    zuhoerer.add(hoere);
    return { fertig, beende: () => ende(true), abbrechen: () => ende(false) };
  }

  // Während Navia spricht: Redet jemand deutlich und eine Weile (0,6 s) rein? Dann beiUnterbrechung().
  // Kurze Geräusche (Husten, Klopfen) reichen nicht. Navias eigene Stimme kommt über den Lautsprecher
  // auch ins Mikrofon: In der ersten 0,8 s messen wir, wie laut dieses Echo höchstens ist, und verlangen deutlich mehr.
  function wacheUnterbrechung(beiUnterbrechung) {
    let messMs = 0;
    let echoMax = 0;
    let lautMs = 0;
    let schwelle = 0.08;
    function hoere(pcm, pegel) {
      if (messMs < 800) {
        messMs += 20;
        echoMax = Math.max(echoMax, pegel);
        if (messMs >= 800) schwelle = Math.max(0.08, echoMax * 1.8, sprachSchwelle() * 2);
        return;
      }
      if (pegel > schwelle) lautMs += 20; else lautMs = Math.max(0, lautMs - 40);
      if (lautMs >= 600) { zuhoerer.delete(hoere); beiUnterbrechung(); }
    }
    zuhoerer.add(hoere);
    return () => zuhoerer.delete(hoere);
  }

  // 16-Bit-Ton -> WAV-Datei (für die Erkennung ohne Live-Verbindung)
  function zuWav(pcm) {
    const puffer = new ArrayBuffer(44 + pcm.length * 2);
    const v = new DataView(puffer);
    const schreibe = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    schreibe(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); schreibe(8, 'WAVE');
    schreibe(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    schreibe(36, 'data'); v.setUint32(40, pcm.length * 2, true);
    new Int16Array(puffer, 44).set(pcm);
    return new Blob([puffer], { type: 'audio/wav' });
  }

  return { oeffne, schliesse, satz, wacheUnterbrechung, zuWav, offen: () => Boolean(strom), pegel: () => pegelJetzt };
})();
