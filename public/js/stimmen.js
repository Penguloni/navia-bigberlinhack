// Stimmen-Probe: alle amerikanischen Katalog-Stimmen von Gradium anhören und eine für Navia wählen.
// Seite: http://localhost:3333/stimmen  (mit ?lang=de die deutschen Stimmen)

(function () {
  const sprache = new URLSearchParams(location.search).get('lang') === 'de' ? 'de' : 'en';
  const satz = sprache === 'de'
    ? 'Hallo Ingrid, ich bin Navia. Hast du heute schon was Schönes vorgehabt?'
    : 'Hi Ingrid, it’s Navia. How did you sleep? I was thinking we could talk about your garden.';
  let ctx = null;
  let laeuft = null;

  // Ganze Probe holen und abspielen (roher Ton, 16 Bit mono)
  async function spiele(id) {
    if (laeuft) { try { laeuft.stop(); } catch { /* egal */ } }
    ctx = ctx || new AudioContext();
    const antwort = await fetch('/api/geraet/ton', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: satz, lang: sprache, stimme: id }),
    });
    if (antwort.status !== 200) { document.getElementById('hinweis').textContent = 'No sound from Gradium (check the key).'; return; }
    const rate = Number(antwort.headers.get('X-Rate')) || 48000;
    const bytes = new Uint8Array(await antwort.arrayBuffer());
    const werte = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
    const puffer = ctx.createBuffer(1, werte.length, rate);
    const kanal = puffer.getChannelData(0);
    for (let i = 0; i < werte.length; i++) kanal[i] = werte[i] / 32768;
    const q = ctx.createBufferSource();
    q.buffer = puffer;
    q.connect(ctx.destination);
    q.start();
    laeuft = q;
  }

  async function waehle(id) {
    await fetch('/api/geraet/stimme-wahl', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, lang: sprache }) });
    lade();
  }

  async function lade() {
    const liste = document.getElementById('liste');
    const a = await fetch('/api/geraet/stimmen?lang=' + sprache);
    const d = await a.json();
    if (!a.ok) { liste.textContent = d.fehler || 'Could not load voices.'; return; }
    liste.replaceChildren(...d.stimmen.map((v) => {
      const zeile = document.createElement('div');
      zeile.className = 'stimme' + (v.id === d.gewaehlt ? ' gewaehlt' : '');
      const text = document.createElement('div');
      const name = document.createElement('b');
      name.textContent = v.name;
      const info = document.createElement('small');
      info.textContent = [v.beschreibung, v.merkmale].filter(Boolean).join(' · ');
      text.append(name, info);
      const hoer = document.createElement('button');
      hoer.type = 'button';
      hoer.textContent = 'Play';
      hoer.addEventListener('click', () => spiele(v.id));
      const nimm = document.createElement('button');
      nimm.type = 'button';
      nimm.className = 'waehlen';
      nimm.textContent = 'Use';
      nimm.addEventListener('click', () => waehle(v.id));
      zeile.append(text, hoer, nimm);
      return zeile;
    }));
  }
  lade();
})();
