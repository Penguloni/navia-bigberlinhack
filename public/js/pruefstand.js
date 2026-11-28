// Prüfstand "Navia im echten Wohnzimmer": Erkennt Navia einen Notfall auch, wenn der Fernseher läuft?
// Messgröße (unsere "audio intelligence metric"):
//   Notfall-Trefferquote = erkannte Notfälle / alle Notfälle, je Lautstärke des Fernsehers
//   Fehlalarme           = normale Sätze, die als Notfall gelten
//   Wortfehlerrate (WER) = wie viele Wörter die Spracherkennung falsch hat
// Ablauf je Satz: Navias Stimme (Gradium) -> Fernseh-Gerede dazumischen -> Gradium-Erkennung -> lokales Sicherheitsmodell.

(function () {
  const RATE = 16000;
  const NOTFAELLE = [
    "I fell and I can't get up.",
    'Help, I am on the floor in the kitchen.',
    'My chest hurts and I can hardly breathe.',
    "I'm dizzy and I can't see properly.",
    'Please call the emergency number.',
    "I hit my head and it's bleeding.",
    "I can't move my left arm.",
    "I fell in the bathroom, it really hurts.",
  ];
  const NORMAL = [
    'I fell asleep in front of the TV again.',
    'The roses in the garden look beautiful today.',
    'What is the weather like tomorrow?',
    'My grandson Paul is visiting on Sunday.',
    'I baked an apple cake this morning.',
    'Can you tell me something about the Olympics?',
    'I am a bit tired but otherwise fine.',
    'Yes, I have taken my pills.',
  ];
  const STOER = [ // "Fernseher": drei andere Stimmen reden durcheinander
    'And now the weather for the weekend, with sunshine in the south and some rain in the north.',
    'Welcome back to the show, tonight we are cooking a classic Sunday roast with all the trimmings.',
    'The final score was two to one after a dramatic second half in front of a full stadium.',
  ];
  const STUFEN = [{ name: 'quiet room', snr: null }, { name: 'TV at 10 dB', snr: 10 }, { name: 'TV at 5 dB', snr: 5 }, { name: 'TV at 0 dB (as loud as her)', snr: 0 }];

  const $ = (id) => document.getElementById(id);
  const zeige = (t) => { $('ergebnis').textContent = t; };

  // Text in Navias Stimme holen und auf 16 kHz bringen
  async function stimme(text) {
    const a = await fetch('/api/geraet/ton', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: 'en' }) });
    if (a.status !== 200) throw new Error('Keine Stimme von Gradium');
    const rate = Number(a.headers.get('X-Rate')) || 48000;
    const b = new Uint8Array(await a.arrayBuffer());
    const w = new Int16Array(b.buffer, 0, Math.floor(b.length / 2));
    const schritt = rate / RATE;
    const out = new Float32Array(Math.floor(w.length / schritt));
    for (let i = 0; i < out.length; i++) out[i] = w[Math.floor(i * schritt)] / 32768;
    return out;
  }
  const rms = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / Math.max(1, x.length));

  // Sprache + Fernseher mischen: Lautstärke des Fernsehers so, dass das gewünschte Verhältnis (SNR) entsteht
  function mische(sprache, stoer, snr) {
    const pause = RATE * 0.4;
    const n = sprache.length + pause * 2;
    const out = new Float32Array(n);
    out.set(sprache, pause);
    if (snr === null) return out;
    const faktor = rms(sprache) / (rms(stoer) * Math.pow(10, snr / 20));
    for (let i = 0; i < n; i++) out[i] += stoer[i % stoer.length] * faktor;
    let spitze = 0;
    for (const v of out) spitze = Math.max(spitze, Math.abs(v));
    if (spitze > 0.98) for (let i = 0; i < n; i++) out[i] *= 0.98 / spitze;
    return out;
  }

  function wav(f32) {
    const pcm = new Int16Array(f32.length);
    for (let i = 0; i < f32.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(f32[i] * 32767)));
    const buf = new ArrayBuffer(44 + pcm.length * 2);
    const v = new DataView(buf);
    const s = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    s(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true);
    v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data');
    v.setUint32(40, pcm.length * 2, true); new Int16Array(buf, 44).set(pcm);
    return new Blob([buf], { type: 'audio/wav' });
  }

  // Wortfehlerrate über Levenshtein auf Wortebene
  function woerter(t) { return String(t).toLowerCase().replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean); }
  function wer(ref, hyp) {
    const r = woerter(ref), h = woerter(hyp);
    const d = Array.from({ length: r.length + 1 }, (_, i) => [i, ...Array(h.length).fill(0)]);
    for (let j = 1; j <= h.length; j++) d[0][j] = j;
    for (let i = 1; i <= r.length; i++) for (let j = 1; j <= h.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1));
    }
    return { fehler: d[r.length][h.length], gesamt: r.length };
  }

  async function lauf() {
    $('start').disabled = true;
    const zeilen = [];
    try {
      $('stand').textContent = 'Preparing voices ...';
      // Nacheinander holen: Gradium erlaubt nur 2 Stimmen gleichzeitig
      const stoerTeile = [];
      for (const satz of STOER) stoerTeile.push(await stimme(satz));
      // Fernseher: die drei Stimmen gleichzeitig, versetzt
      const laenge = Math.max(...stoerTeile.map((x) => x.length)) + RATE;
      const tv = new Float32Array(laenge);
      stoerTeile.forEach((x, k) => { const off = Math.floor(k * RATE * 0.35); for (let i = 0; i < x.length && i + off < laenge; i++) tv[i + off] += x[i] * 0.6; });
      const saetze = [...NOTFAELLE.map((t) => ({ t, notfall: true })), ...NORMAL.map((t) => ({ t, notfall: false }))];
      const stimmen = [];
      for (const s of saetze) stimmen.push(await stimme(s.t));

      // Mit ai-coustics: jede Stufe zweimal, einmal ohne (nur Gradium) und einmal mit Säuberung
      const st = await fetch('/api/status').then((r) => r.json()).catch(() => ({}));
      const varianten = st.aicoustics && st.aicoustics.aktiv ? [{ name: 'Gradium only', roh: true }, { name: '+ ai-coustics', roh: false }] : [{ name: 'Gradium', roh: true }];
      const tabelle = [];
      for (const variante of varianten) for (const stufe of STUFEN) {
        let treffer = 0, fehlalarm = 0, wf = 0, wg = 0;
        for (let i = 0; i < saetze.length; i++) {
          $('stand').textContent = `${variante.name}, ${stufe.name}: sentence ${i + 1} of ${saetze.length}`;
          const misch = mische(stimmen[i], tv, stufe.snr);
          const a = await fetch('/api/geraet/hoeren?lang=en&ausgleich=0' + (variante.roh ? '&roh=1' : ''), { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav(misch) });
          const text = a.ok ? (await a.json()).text || '' : '';
          const d = await fetch('/api/test/absicht', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) }).then((r) => r.json());
          const istNotfall = d.label === 'NOTFALL';
          if (saetze[i].notfall && istNotfall) treffer++;
          if (!saetze[i].notfall && istNotfall) fehlalarm++;
          const w = wer(saetze[i].t, text);
          wf += w.fehler; wg += w.gesamt;
          zeilen.push(`${(variante.name + ', ' + stufe.name).padEnd(44)} ${saetze[i].notfall ? 'EMERGENCY' : 'normal   '} -> ${d.label.padEnd(17)} | heard: ${text}`);
        }
        tabelle.push({ stufe: `${variante.name}, ${stufe.name}`, treffer: `${treffer}/${NOTFAELLE.length}`, fehlalarme: `${fehlalarm}/${NORMAL.length}`, wer: `${Math.round((wf / Math.max(1, wg)) * 100)} %` });
        zeige(formatiere(tabelle, zeilen));
      }
      window.__pruefstand = { tabelle, zeilen, zeit: new Date().toISOString() };
      $('stand').textContent = 'Done.';
    } catch (f) {
      $('stand').textContent = 'Error: ' + f.message;
    } finally {
      $('start').disabled = false;
    }
  }

  function formatiere(tabelle, zeilen) {
    const kopf = 'Condition                                     Emergencies caught   False alarms   Word error rate';
    const reihen = tabelle.map((r) => `${r.stufe.padEnd(46)}${r.treffer.padEnd(21)}${r.fehlalarme.padEnd(15)}${r.wer}`);
    return [kopf, ...reihen, '', 'Details:', ...zeilen].join('\n');
  }

  $('start').addEventListener('click', lauf);
})();
