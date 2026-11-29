// Gerät im Browser. Ablauf: Knopf halten -> aufnehmen -> Gradium macht Text -> Server ordnet ein und antwortet -> Navia spricht.
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const geraet = $('#geraet'), hinweis = $('#hinweis'), gespraech = $('#gespraech');
  let info = { partner: {}, offline: false, profil: { seniorin: 'Ingrid', ki: 'Navia' } };
  let nimmtAuf = false, beschaeftigt = false, pegelTimer = null;

  function zustand(z, text) { geraet.dataset.zustand = z; if (text !== undefined) hinweis.textContent = text; }

  // ---------- Partner-Anzeige ----------
  // Anzeige der Etiketten auf Englisch (intern bleiben NOTFALL, TABLETTE_GENOMMEN, NOCH_NICHT, PLAUDERN)
  const ETIKETT_NAME = { NOTFALL: 'EMERGENCY', TABLETTE_GENOMMEN: 'MEDICATION TAKEN', NOCH_NICHT: 'NOT YET', PLAUDERN: 'SMALL TALK' };
  const NAMEN = { gradium: 'Gradium', gemini: 'Gemini', tavily: 'Tavily', distil: 'distil labs', vonageAnruf: 'Vonage Voice', vonageVerify: 'Vonage Verify', clickhouse: 'ClickHouse' };
  async function ladeInfo() {
    try {
      info = await (await fetch('/api/info')).json();
      // Partner-Liste mit DOM-Bausteinen statt innerHTML
      $('#partner').replaceChildren(...Object.keys(NAMEN).map((k) => {
        const s = document.createElement('span');
        if (info.partner[k]) s.className = 'an';
        s.title = info.partner[k] ? 'connected' : 'fallback';
        s.textContent = NAMEN[k];
        return s;
      }));
      $('#netz').hidden = !info.offline;
      const knopf = $('#internet'); knopf.classList.toggle('aus', info.offline); knopf.textContent = info.offline ? 'Internet on' : 'Internet off';
    } catch (e) { /* Server startet noch */ }
  }

  // ---------- Untertitel ----------
  function zeile(wer, text, etikett) {
    const leer = gespraech.querySelector('.leer'); if (leer) leer.remove();
    const d = document.createElement('div');
    d.className = 'zeile ' + (wer === 'navia' ? 'navia' : 'ingrid');
    // Nur Text einsetzen, nie HTML: Namen und Sätze kommen vom Server bzw. aus der Spracherkennung
    const name = document.createElement('span'); name.className = 'wer';
    name.textContent = wer === 'navia' ? info.profil.ki : info.profil.seniorin;
    const absatz = document.createElement('p'); absatz.textContent = text;
    d.append(name, absatz);
    if (etikett) {
      const e = document.createElement('span');
      e.className = 'etikett ' + String(etikett.etikett).replace(/[^\w-]/g, '');
      const klein = document.createElement('small');
      klein.textContent = `${etikett.quelle === 'regeln' ? 'rules' : 'safety model'} · ${etikett.ms} ms`;
      e.append(ETIKETT_NAME[etikett.etikett] || String(etikett.etikett).replace('_', ' '), klein);
      d.appendChild(e);
    }
    gespraech.appendChild(d);
    while (gespraech.children.length > 8) gespraech.firstChild.remove();
  }

  // ---------- Sprechen: Gradium, sonst Browser-Stimme ----------
  let audio = null;
  // Sprache der Browser-Ersatzstimme und -erkennung: Englisch für den Pitch, mit ?lang=de Deutsch
  const SPRACHE = new URLSearchParams(location.search).get('lang') === 'de' ? 'de-DE' : 'en-US';
  // Ist der Text deutsch? Dann deutsche Stimme, sonst englische (im Zweifel Englisch)
  function textIstDeutsch(t) {
    const w = String(t).toLowerCase().match(/[a-zäöüß']+/g) || [];
    const de = w.filter(x => /^(ich|du|der|die|das|und|ist|es|mein|dein|was|ja|nicht|zu|von|für|dass|jetzt|wird|hast|dich|dir|mir|bin|hab|habe)$/.test(x)).length;
    const en = w.filter(x => /^(i|you|the|a|and|is|it|my|your|what|yes|not|to|of|for|that|this|now|will|have|am)$/.test(x)).length;
    return de > en;
  }
  // Chrome lädt die Stimmen erst nach und nach: kurz warten, sonst spricht die deutsche Standardstimme
  function stimmenLaden() {
    return new Promise(ok => {
      const v = speechSynthesis.getVoices();
      if (v.length) return ok(v);
      speechSynthesis.onvoiceschanged = () => ok(speechSynthesis.getVoices());
      setTimeout(() => ok(speechSynthesis.getVoices()), 1500);
    });
  }
  async function browserStimme(text) {
    if (!window.speechSynthesis) return;
    const deutsch = textIstDeutsch(text);
    const lang = deutsch ? 'de-DE' : 'en-US';
    const alle = await stimmenLaden();
    const passend = alle.filter(v => v.lang.toLowerCase().startsWith(deutsch ? 'de' : 'en'));
    const lieblinge = deutsch ? /Katja|Seraphina|Amala|Hedda|Google Deutsch/i : /Aria|Jenny|Sonia|Libby|Google US English|Google UK English Female|Zira/i;
    const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = 0.95;
    u.voice = passend.find(v => lieblinge.test(v.name)) || passend[0] || null;
    await new Promise(ok => { u.onend = u.onerror = ok; speechSynthesis.speak(u); });
  }
  async function sagen(text, alarm) {
    zustand(alarm ? 'alarm' : 'spricht', '');
    zeile('navia', text);
    try {
      const r = await fetch('/api/sprechen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      if (!r.ok) throw new Error('keine Gradium-Stimme');
      const url = URL.createObjectURL(await r.blob());
      audio = new Audio(url);
      await new Promise(ok => { audio.onended = audio.onerror = ok; audio.play().catch(ok); });
      URL.revokeObjectURL(url);
    } catch (e) { await browserStimme(text); }
    if (hoeren) hoeren.fertig();
    if (!alarm) ruhe();
  }

  // ---------- Ein Satz von Ingrid ----------
  async function satzSchicken(text) {
    if (!text || beschaeftigt) return;
    beschaeftigt = true;
    zustand('denkt', '');
    try {
      const r = await fetch('/api/satz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      const d = await r.json();
      zeile('ingrid', text, d.etikett ? { etikett: d.etikett, quelle: d.sicherheit, ms: d.ms } : null);
      await sagen(d.antwort || 'Sorry, I did not understand that.', d.etikett === 'NOTFALL');
      if (d.etikett === 'NOTFALL') setTimeout(ruhe, 8000);
    } catch (e) { zustand('ruhe', 'No connection to Navia. Please try again.'); }
    beschaeftigt = false;
  }

  // ---------- Ersatz ohne Gradium: Spracherkennung des Browsers (Chrome, Sprache siehe SPRACHE) ----------
  // Damit man sofort mit Navia reden kann. Mit GRADIUM_API_KEY übernimmt Gradium.
  const Erkennung = window.SpeechRecognition || window.webkitSpeechRecognition;
  let erkenner = null, erkannt = '';
  function browserHoerenStart() {
    erkenner = new Erkennung(); erkenner.lang = SPRACHE; erkenner.interimResults = true; erkenner.continuous = true;
    erkannt = '';
    erkenner.onresult = e => {
      erkannt = Array.from(e.results).map(r => r[0].transcript).join(' ').trim();
      hinweis.textContent = '“' + erkannt + '”';
      geraet.style.setProperty('--pegel', '0.6');
    };
    erkenner.onerror = e => { if (e.error === 'not-allowed') zustand('ruhe', 'Microphone not allowed'); };
    erkenner.start();
    nimmtAuf = true; zustand('hoert', 'Listening …');
  }
  function browserHoerenStopp() {
    nimmtAuf = false;
    const fertig = () => { geraet.style.setProperty('--pegel', '0'); if (erkannt) satzSchicken(erkannt); else zustand('ruhe', 'I did not catch that. Once more?'); };
    erkenner.onend = () => setTimeout(fertig, 50);   // letzte Wörter abwarten
    erkenner.stop();
  }

  // ---------- Vorschau (Deck, Artefakt): Navia hört dauerhaft zu, einfach reden ----------
  const hoeren = window.NAVIA_HOEREN || null;
  let hoertZu = false;
  function ruhe() {
    geraet.style.setProperty('--pegel', '0');
    zustand('ruhe', hoertZu ? 'Listening. Just talk.' : 'Hold the button or the space bar, then speak');
  }
  if (hoeren) {
    hoeren.aufSatz(t => { if (!beschaeftigt) satzSchicken(t); });
    hoeren.aufTeil(t => { if (!beschaeftigt && t) { zustand('hoert', '“' + t + '”'); geraet.style.setProperty('--pegel', '0.5'); } });
    hoeren.aufAktiv(an => { hoertZu = !!an; if (!beschaeftigt) ruhe(); });
    hoertZu = hoeren.laeuft();
    setTimeout(() => { if (!beschaeftigt) ruhe(); }, 0);
  }

  // ---------- Aufnahme ----------
  async function aufnahmeStart() {
    if (nimmtAuf || beschaeftigt) return;
    if (audio) audio.pause(); if (window.speechSynthesis) speechSynthesis.cancel();
    // Vorschau: ein Druck schaltet das Dauer-Zuhören ein (falls es noch nicht läuft)
    if (hoeren) { if (hoertZu || hoeren.starten()) return; }
    if (!info.partner.gradium) {
      if (info.offline) { zustand('ruhe', 'Offline: tap a sentence below or type'); return; }
      if (Erkennung) return browserHoerenStart();
      zustand('ruhe', 'Gradium not connected: tap a sentence below or type'); $('#eingabe').focus(); return;
    }
    try { await NaviaAufnahme.start(); } catch (e) { zustand('ruhe', 'Microphone not allowed'); return; }
    nimmtAuf = true; zustand('hoert', 'Listening …');
    pegelTimer = setInterval(() => geraet.style.setProperty('--pegel', Math.min(1, NaviaAufnahme.lautstaerke() * 6).toFixed(2)), 80);
  }
  async function aufnahmeStopp() {
    if (!nimmtAuf) return;
    if (erkenner && !info.partner.gradium) return browserHoerenStopp();
    nimmtAuf = false; clearInterval(pegelTimer);
    const { blob, sekunden } = await NaviaAufnahme.stopp();
    if (sekunden < 0.4) { zustand('ruhe', 'Hold a little longer'); return; }
    zustand('denkt', '');
    try {
      const r = await fetch('/api/hoeren', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: blob });
      const d = await r.json();
      if (!r.ok || !d.text) throw new Error(d.fehler || 'nichts verstanden');
      await satzSchicken(d.text);
    } catch (e) { zustand('ruhe', 'I did not catch that. Once more?'); }
  }
  const knopf = $('#knopf');
  knopf.addEventListener('pointerdown', e => { e.preventDefault(); aufnahmeStart(); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => knopf.addEventListener(ev, aufnahmeStopp));
  document.addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) aufnahmeStart(); }
    const knopfNr = document.querySelector(`.saetze button:nth-child(${e.key})`);
    if (/^[1-5]$/.test(e.key) && knopfNr) satzSchicken(knopfNr.dataset.satz);
  });
  document.addEventListener('keyup', e => { if (e.code === 'Space') aufnahmeStopp(); });

  // ---------- Demo-Leiste ----------
  document.querySelectorAll('.saetze button').forEach(b => b.addEventListener('click', () => satzSchicken(b.dataset.satz)));
  $('#tippen').addEventListener('submit', e => { e.preventDefault(); const t = $('#eingabe').value.trim(); $('#eingabe').value = ''; satzSchicken(t); });
  const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then(r => r.json());
  $('#erinnerung').addEventListener('click', () => post('/api/demo/erinnerung'));
  $('#zeitsprung').addEventListener('click', () => post('/api/demo/zeitsprung'));
  $('#internet').addEventListener('click', async () => { await post('/api/demo/offline', { an: !info.offline }); ladeInfo(); });

  // Das Gerät fragt den Server, ob es von sich aus etwas sagen soll (Erinnerung, Nachfrage)
  setInterval(async () => {
    if (beschaeftigt || nimmtAuf) return;
    try {
      const d = await (await fetch('/api/geraet')).json();
      for (const t of d.sagen) { beschaeftigt = true; await sagen(t); beschaeftigt = false; }
      if (d.offline !== info.offline) ladeInfo();
    } catch (e) {}
  }, 2000);

  if (window.speechSynthesis) speechSynthesis.getVoices();
  ladeInfo(); setInterval(ladeInfo, 10000);
})();
