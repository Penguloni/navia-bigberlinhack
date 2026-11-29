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

  // Die letzten 1,5 Sekunden merken. So fehlt der Anfang nicht, wenn Ingrid sofort losredet
  // (während die Verbindung zu Gradium noch aufgeht) oder wenn sie Navia ins Wort fällt.
  const vorlauf = []; // { pcm, pegel, nr }
  let vorlaufLaenge = 0;
  const VORLAUF_MAX = RATE * 1.5;
  let zaehler = 0; // fortlaufende Nummer jedes 20-ms-Stücks

  const zuhoerer = new Set(); // bekommen jedes 20-ms-Stück (Aufnahme, Unterbrechen)

  // Zwei Aufrufe gleichzeitig dürfen nicht zwei Mikrofone öffnen (das erste bliebe sonst unbemerkt an)
  let oeffnet = null;
  async function oeffne() {
    if (strom) return;
    if (oeffnet) return oeffnet;
    oeffnet = (async () => {
      strom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      ctx = new AudioContext();
      await ctx.audioWorklet.addModule('/js/pcm-worklet.js');
      quelle = ctx.createMediaStreamSource(strom);
      knoten = new AudioWorkletNode(ctx, 'pcm-sammler');
      knoten.port.onmessage = (e) => stueck(e.data.pcm, e.data.pegel);
      quelle.connect(knoten);
    })();
    try { await oeffnet; } finally { oeffnet = null; }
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
    vorlauf.push({ pcm, pegel, nr: zaehler++ });
    vorlaufLaenge += pcm.length;
    while (vorlaufLaenge > VORLAUF_MAX) vorlaufLaenge -= vorlauf.shift().pcm.length;
    for (const f of [...zuhoerer]) f(pcm, pegel);
  }

  // Ab wann gilt etwas als Sprache? Mindestens 0,015, und deutlich über dem Grundrauschen
  const sprachSchwelle = () => Math.max(0.015, rauschen * 3);

  // Einen Satz aufnehmen. Endet von selbst nach stilleMs Ruhe, nach 8 s ohne Sprache (dann null) oder nach 30 s.
  // Mit Live-Erkennung beendet meist Gradium den Satz früher (beende), weil es hört, dass der Satz zu Ende ist.
  // Die Ruhe-Regel ist dann nur noch der Notnagel und darf lang sein, damit Denkpausen nicht abschneiden.
  // mitVorlauf: die letzten 1,2 s vor dem Start mitnehmen (nach dem Reinreden)
  // beiStueck(pcm): bekommt den Ton sofort, z.B. für die Live-Erkennung
  // abNr: alles ab diesem Stück mitnehmen (Nummer von jetzt(), z.B. gemerkt, als Navia aufgehört hat zu sprechen)
  function satz({ mitVorlauf = false, abNr = null, beiStueck = null, stilleMs: stilleGrenze = 1500 } = {}) {
    const frueher = mitVorlauf
      ? vorlauf.slice(-60) // die letzten 1,2 s vor dem Reinreden (die Erkennung braucht selbst gut 0,5 s)
      : abNr !== null ? vorlauf.filter((v) => v.nr >= abNr) : [];
    const teile = frueher.map((v) => v.pcm);
    if (beiStueck) teile.forEach((t) => beiStueck(t));
    let gesprochenMs = mitVorlauf ? 300 : frueher.filter((v) => v.pegel > sprachSchwelle()).length * 20;
    let stilleMs = 0;
    let gesamtMs = 0;
    let fertigMelden;
    const fertig = new Promise((r) => { fertigMelden = r; });

    let vorbei = false;
    let grenze = stilleGrenze;
    // sicher: Gradium hat Wörter gehört, dann zählt der Ton auch, wenn er leise war
    function ende(mitTon, sicher = false) {
      if (vorbei) return;
      vorbei = true;
      zuhoerer.delete(hoere);
      if (!mitTon || (!sicher && gesprochenMs < 250)) return fertigMelden(null);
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
      if (gesprochen && stilleMs > grenze) ende(true);
      else if (!gesprochen && gesamtMs > 8000) ende(false);
      else if (gesamtMs > 30000) ende(true);
    }
    zuhoerer.add(hoere);
    return {
      fertig,
      beende: (sicher = false) => ende(true, sicher),
      abbrechen: () => ende(false),
      // Gradium hat schon Wörter gehört: zählt als gesprochen, auch wenn es leise war
      gehoert: () => { if (gesprochenMs < 300) gesprochenMs = 300; },
      // Ruhe-Grenze ändern (lang, sobald Gradiums Satzende-Erkennung sicher läuft)
      setzeStille: (ms) => { grenze = ms; },
    };
  }

  // Während Navia spricht: Redet jemand deutlich und eine Weile (0,6 s) rein? Dann beiUnterbrechung().
  // Kurze Geräusche (Husten, Klopfen) reichen nicht. Navias eigene Stimme kommt über den Lautsprecher
  // auch ins Mikrofon: In der ersten 0,8 s messen wir, wie laut dieses Echo höchstens ist, und verlangen deutlich mehr.
  // Problem vorher: Navias eigene Stimme kommt aus dem Lautsprecher ins Mikrofon. Wurde sie nach dem
  // ersten Satz lauter, hielt Navia das für Reinreden und hörte mitten in der Antwort auf.
  // Jetzt: Wir kennen die Lautstärke der eigenen Stimme (window.NaviaAusgabe) und lernen am Anfang,
  // wie viel davon als Echo im Mikrofon ankommt. Unterbrochen wird nur, wenn das Mikrofon deutlich
  // lauter ist als dieses Echo, und das über 0,7 Sekunden.
  function wacheUnterbrechung(beiUnterbrechung) {
    const ausgabe = window.NaviaAusgabe;
    let messMs = 0; // gemessen wird nur, solange Navia hörbar spricht
    let echoMax = 0; // ohne Vergleichswert (Ersatzstimmen): lautestes Mikrofon in der Messzeit
    let verhaeltnis = 0; // Echo im Mikrofon geteilt durch eigene Lautstärke
    let lautMs = 0;
    function hoere(pcm, pegel) {
      const aus = ausgabe ? ausgabe.pegel() : null;
      // Empfindlicher als vorher (0,08 / 2,5-fach / 0,7 s): am Laptop-Mikrofon griff Reinreden sonst kaum
      const grund = Math.max(0.06, sprachSchwelle() * 2);
      if (aus === null) {
        // Ersatzweg ohne Vergleichswert: wie früher, aber vorsichtiger
        if (messMs < 800) { messMs += 20; echoMax = Math.max(echoMax, pegel); return; }
        if (pegel > Math.max(grund, echoMax * 2.2)) lautMs += 20; else lautMs = Math.max(0, lautMs - 40);
      } else {
        if (messMs < 800) {
          if (aus > 0.01) { messMs += 20; verhaeltnis = Math.max(verhaeltnis, pegel / aus); }
          return;
        }
        const echo = verhaeltnis * aus;
        if (pegel > Math.max(grund, echo * 2.2)) lautMs += 20; else lautMs = Math.max(0, lautMs - 30);
      }
      if (lautMs >= 500) { zuhoerer.delete(hoere); beiUnterbrechung(); }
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

  return { oeffne, schliesse, satz, wacheUnterbrechung, zuWav, offen: () => Boolean(strom), pegel: () => pegelJetzt, jetzt: () => zaehler };
})();
