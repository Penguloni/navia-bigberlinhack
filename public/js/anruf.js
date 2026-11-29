// Anruf auf Annas Handy, in der Demo simuliert.
// Ist kein echter Telefonanruf eingerichtet (Vonage Voice braucht eine gekaufte Nummer),
// klingelt Annas Familien-App: Anruf annehmen, Navias Ansage hören, auflegen.
// So sieht die Jury, was im echten Produkt auf Annas Telefon passiert.

const TEXTE = {
  en: { wer: 'Navia', wo: 'Ingrid’s home', klingelt: 'calling…', annehmen: 'Accept', ablehnen: 'Decline', laeuft: 'Navia is speaking', ende: 'Call ended', auflegen: 'Hang up', hinweis: 'Demo call in the app. In the product this is a real phone call.' },
  de: { wer: 'Navia', wo: 'bei Ingrid', klingelt: 'ruft an …', annehmen: 'Annehmen', ablehnen: 'Ablehnen', laeuft: 'Navia spricht', ende: 'Anruf beendet', auflegen: 'Auflegen', hinweis: 'Demo-Anruf in der App. Im Produkt ist das ein echter Telefonanruf.' },
};

let offen = null;

// Stil einmal nachladen (eigene Datei, wegen der Sicherheitsregeln der Seite)
function stilLaden() {
  if (document.getElementById('anrufStil')) return;
  const l = document.createElement('link');
  l.id = 'anrufStil';
  l.rel = 'stylesheet';
  l.href = '/css/anruf.css';
  document.head.append(l);
}

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text) e.textContent = text;
  return e;
}

// Klingelton: zwei weiche Töne, alle 2 Sekunden (falls der Browser Ton erlaubt)
function klingeln(ctx) {
  let aus = false;
  function einmal() {
    if (aus) return;
    const t = ctx.currentTime + 0.02;
    [[784, 0], [988, 0.18], [784, 0.36], [988, 0.54]].forEach(([f, v]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t + v);
      g.gain.linearRampToValueAtTime(0.12, t + v + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + v + 0.17);
      o.connect(g); g.connect(ctx.destination);
      o.start(t + v); o.stop(t + v + 0.2);
    });
    setTimeout(einmal, 2000);
  }
  einmal();
  return () => { aus = true; };
}

// Navias Ansage abspielen (roher Ton vom Gerät-Server, wie beim Gerät)
async function spieleAnsage(ctx, text, sprache) {
  try {
    const a = await fetch('/api/geraet/ton', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: sprache }) });
    if (a.status !== 200) throw new Error('kein Ton');
    const rate = Number(a.headers.get('X-Rate')) || 48000;
    const bytes = new Uint8Array(await a.arrayBuffer());
    const werte = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
    const puffer = ctx.createBuffer(1, werte.length, rate);
    const kanal = puffer.getChannelData(0);
    for (let i = 0; i < werte.length; i++) kanal[i] = werte[i] / 32768;
    const q = ctx.createBufferSource();
    q.buffer = puffer;
    q.connect(ctx.destination);
    q.start();
    await new Promise((r) => { q.onended = r; });
  } catch {
    // Ersatz: Stimme des Browsers
    await new Promise((r) => {
      if (!('speechSynthesis' in window)) return setTimeout(r, 3000);
      const s = new SpeechSynthesisUtterance(text);
      s.lang = sprache === 'de' ? 'de-DE' : 'en-US';
      s.onend = r; s.onerror = r;
      speechSynthesis.speak(s);
    });
  }
}

export function zeigeAnruf({ text, sprache = 'en' }) {
  if (offen) return;
  stilLaden();
  const t = TEXTE[sprache === 'de' ? 'de' : 'en'];
  let ctx = null;
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* ohne Ton */ }
  let stoppeKlingeln = () => {};
  if (ctx) { ctx.resume().catch(() => {}); stoppeKlingeln = klingeln(ctx); }

  const flaeche = el('div', 'anruf');
  flaeche.setAttribute('role', 'dialog');
  flaeche.setAttribute('aria-label', `${t.wer}, ${t.klingelt}`);
  const bild = el('div', 'anruf-bild');
  const zeichen = el('img');
  zeichen.src = '/img/zeichen.png';
  zeichen.alt = '';
  bild.append(zeichen);
  const name = el('p', 'anruf-name', t.wer);
  const wo = el('p', 'anruf-wo', t.wo);
  const zustand = el('p', 'anruf-zustand', t.klingelt);
  const knoepfe = el('div', 'anruf-knoepfe');
  const nein = el('button', 'anruf-nein', t.ablehnen);
  const ja = el('button', 'anruf-ja', t.annehmen);
  nein.type = 'button'; ja.type = 'button';
  nein.setAttribute('aria-label', t.ablehnen);
  ja.setAttribute('aria-label', t.annehmen);
  ja.dataset.text = t.annehmen;
  knoepfe.append(nein, ja);
  const hinweis = el('p', 'anruf-hinweis', t.hinweis);
  flaeche.append(bild, name, wo, zustand, knoepfe, hinweis);
  document.body.append(flaeche);
  offen = flaeche;

  const schliessen = () => {
    if ('speechSynthesis' in window) speechSynthesis.cancel(); // Nach dem Auflegen spricht nichts mehr weiter
    stoppeKlingeln();
    flaeche.classList.add('weg');
    setTimeout(() => { flaeche.remove(); offen = null; if (ctx) ctx.close().catch(() => {}); }, 400);
  };
  // Niemand nimmt ab: nach 40 Sekunden aufhören zu klingeln
  const zeitlimit = setTimeout(schliessen, 40000);

  nein.addEventListener('click', () => { clearTimeout(zeitlimit); schliessen(); });
  ja.addEventListener('click', async () => {
    clearTimeout(zeitlimit);
    stoppeKlingeln();
    flaeche.classList.add('laeuft');
    zustand.textContent = t.laeuft;
    knoepfe.replaceChildren(nein);
    nein.textContent = '';
    nein.setAttribute('aria-label', t.auflegen);
    if (!ctx) { try { ctx = new AudioContext(); } catch { /* egal */ } }
    if (ctx) await ctx.resume().catch(() => {});
    await spieleAnsage(ctx, text, sprache);
    if (!offen) return;
    zustand.textContent = t.ende;
    setTimeout(schliessen, 1400);
  });
}
