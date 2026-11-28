// Das Gerät bei Ingrid: zuhören, verstehen lassen, antworten, vorlesen.
// Zustände (sieht man an body[data-zustand]): ruhe, hoert, denkt, spricht

(function () {
  const $ = (id) => document.getElementById(id);
  const koerper = document.body;
  let modus = 'gradium'; // gradium | browser | tippen
  let beschaeftigt = false;
  let audioErlaubt = false; // Browser spielen Ton erst nach dem ersten Tippen ab

  function zustand(z) {
    koerper.dataset.zustand = z;
    $('knopfText').textContent = { ruhe: 'Sprechen', hoert: 'Ich höre zu', denkt: 'Moment …', spricht: 'Ich spreche' }[z];
  }

  // ---------- Uhr ----------
  function uhr() {
    const jetzt = new Date();
    $('uhrzeit').textContent = jetzt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    $('datum').textContent = jetzt.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  uhr();
  setInterval(uhr, 10000);

  // ---------- Netzanzeige ----------
  function netzAnzeige(offline) {
    $('netz').classList.toggle('aus', offline);
    $('netzText').textContent = offline ? 'Ohne Internet' : 'Mit Internet';
  }

  // ---------- Sprechen (Text -> Ton) ----------
  async function vorlesen(text) {
    zustand('spricht');
    try {
      const antwort = await fetch('/api/geraet/stimme', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
      });
      if (antwort.status === 200 && audioErlaubt) {
        const url = URL.createObjectURL(await antwort.blob());
        await spieleAb(url);
        URL.revokeObjectURL(url);
        return;
      }
    } catch { /* weiter mit Browser-Stimme */ }
    await browserStimme(text);
  }

  function spieleAb(url) {
    return new Promise((fertig) => {
      const ton = new Audio(url);
      ton.onended = fertig;
      ton.onerror = fertig;
      ton.play().catch(fertig);
    });
  }

  // Eingebaute Stimme des Browsers: funktioniert auch ohne Internet
  function browserStimme(text) {
    return new Promise((fertig) => {
      if (!('speechSynthesis' in window) || !audioErlaubt) return setTimeout(fertig, 1200);
      const satz = new SpeechSynthesisUtterance(text);
      satz.lang = 'de-DE';
      satz.rate = 0.92;
      const deutsch = speechSynthesis.getVoices().find((v) => v.lang && v.lang.startsWith('de'));
      if (deutsch) satz.voice = deutsch;
      satz.onend = fertig;
      satz.onerror = fertig;
      speechSynthesis.cancel();
      speechSynthesis.speak(satz);
    });
  }

  // ---------- Hören (Ton -> Text) ----------
  async function hoereMitGradium() {
    zustand('hoert');
    await new Promise((weiter) => window.Aufnahme.start(weiter).catch(weiter));
    const wav = await window.Aufnahme.stopp();
    if (!wav || wav.size < 8000) return '';
    zustand('denkt');
    const antwort = await fetch('/api/geraet/hoeren', { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav });
    if (!antwort.ok) throw new Error('hoeren');
    return (await antwort.json()).text || '';
  }

  function hoereMitBrowser() {
    return new Promise((fertig, fehler) => {
      const Erkennung = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Erkennung) return fehler(new Error('keine Spracherkennung'));
      const erkennung = new Erkennung();
      erkennung.lang = 'de-DE';
      erkennung.interimResults = false;
      erkennung.onresult = (e) => fertig(e.results[0][0].transcript);
      erkennung.onerror = () => fertig('');
      erkennung.onend = () => fertig('');
      zustand('hoert');
      erkennung.start();
    });
  }

  // ---------- Ein ganzer Gesprächsschritt ----------
  async function verarbeite(text) {
    text = String(text || '').trim();
    if (!text) { zustand('ruhe'); return; }
    $('duText').textContent = '„' + text + '“';
    zustand('denkt');
    try {
      const antwort = await fetch('/api/geraet/sagen', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
      });
      const daten = await antwort.json();
      $('naviaText').textContent = daten.antwort;
      // Der Demo-Seite (falls vorhanden) melden, was erkannt wurde
      if (window.parent !== window) window.parent.postMessage({ typ: 'erkannt', absicht: daten.absicht, quelle: daten.quelle }, location.origin);
      await vorlesen(daten.antwort);
    } catch {
      $('naviaText').textContent = 'Entschuldige, da ist etwas schiefgegangen.';
    }
    zustand('ruhe');
  }

  async function zuhoeren() {
    if (beschaeftigt) return;
    beschaeftigt = true;
    try {
      let text = '';
      if (modus === 'gradium') {
        try { text = await hoereMitGradium(); } catch { modus = 'browser'; text = await hoereMitBrowser().catch(() => ''); }
      } else if (modus === 'browser') {
        text = await hoereMitBrowser().catch(() => '');
      }
      await verarbeite(text);
    } finally {
      beschaeftigt = false;
      zustand('ruhe');
    }
  }

  // Knopf: zuhören starten, oder bei laufender Aufnahme stoppen
  $('knopf').addEventListener('click', () => {
    audioErlaubt = true;
    if (modus === 'tippen') { $('tippenFeld').focus(); return; }
    if (koerper.dataset.zustand === 'hoert' && modus === 'gradium') { window.Aufnahme.beende(); return; }
    zuhoeren();
  });

  // Eintippen (für die Demo und wenn kein Mikrofon da ist)
  $('tippen').addEventListener('submit', async (e) => {
    e.preventDefault();
    audioErlaubt = true;
    const text = $('tippenFeld').value;
    $('tippenFeld').value = '';
    if (beschaeftigt) return;
    beschaeftigt = true;
    await verarbeite(text);
    beschaeftigt = false;
  });

  // Taste "T" blendet das Eingabefeld ein
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 't' && document.activeElement.tagName !== 'INPUT') {
      $('tippen').hidden = !$('tippen').hidden;
      if (!$('tippen').hidden) $('tippenFeld').focus();
    }
  });

  // Nachrichten von der Demo-Seite (Satz eintippen)
  window.addEventListener('message', async (e) => {
    if (e.origin !== location.origin || !e.data) return;
    if (e.data.typ === 'ton-erlaubt') audioErlaubt = true;
    if (e.data.typ === 'satz' && !beschaeftigt) {
      beschaeftigt = true;
      await verarbeite(e.data.text);
      beschaeftigt = false;
    }
  });

  // ---------- Live vom Server: Erinnerungen, Netzstatus ----------
  function verbinde() {
    const quelle = new EventSource('/api/geraet/live');
    quelle.addEventListener('sagen', async (e) => {
      const { text } = JSON.parse(e.data);
      $('duText').textContent = '';
      $('naviaText').textContent = text;
      if (beschaeftigt) return;
      beschaeftigt = true;
      await vorlesen(text);
      beschaeftigt = false;
      zustand('ruhe');
      // Nach einer Erinnerung direkt zuhören, damit Ingrid antworten kann
      if (modus !== 'tippen' && audioErlaubt) zuhoeren();
    });
    quelle.addEventListener('netz', (e) => netzAnzeige(JSON.parse(e.data).offline));
  }

  // ---------- Start ----------
  fetch('/api/status').then((a) => a.json()).then((s) => {
    netzAnzeige(s.offline);
    const kannAufnehmen = navigator.mediaDevices && window.MediaRecorder;
    if (s.dienste.gradium && kannAufnehmen) modus = 'gradium';
    else if (window.SpeechRecognition || window.webkitSpeechRecognition) modus = 'browser';
    else modus = 'tippen';
    if (modus === 'tippen') $('tippen').hidden = false;
    $('naviaText').textContent = `Hallo ${s.senior}, ich bin ${s.navia}. Tipp auf den Knopf und sprich mit mir.`;
  }).catch(() => {});
  verbinde();
  zustand('ruhe');
})();
