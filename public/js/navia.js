// Das Gerät bei Ingrid: zuhören, verstehen lassen, antworten, vorlesen.
// Zustände (body[data-zustand]): ruhe, hoert, denkt, spricht, alarm
// Bedienung: Knopf drücken und halten (oder Leertaste halten), sprechen, loslassen.
// Kurz tippen geht auch: dann stoppt die Aufnahme bei Stille von selbst.

(function () {
  const $ = (id) => document.getElementById(id);
  const { t, lang } = window.Navia;
  const koerper = document.body;
  let modus = 'gradium'; // gradium | browser | tippen
  let beschaeftigt = false;
  // Browser spielen Ton erst nach der ersten Berührung ab. Jeder Klick oder Tastendruck auf dem Gerät schaltet ihn frei.
  let audioErlaubt = !!(navigator.userActivation && navigator.userActivation.hasBeenActive);
  const tonFrei = () => { audioErlaubt = true; };
  window.addEventListener('pointerdown', tonFrei);
  window.addEventListener('keydown', tonFrei);
  let gedruecktSeit = 0;
  // Sprache des laufenden Gesprächs: so weiß die Spracherkennung, ob Deutsch oder Englisch kommt
  let gespraechsSprache = null;
  let gespraechsZeit = 0;
  function merkeSprache(sprache) { if (sprache === 'de' || sprache === 'en') { gespraechsSprache = sprache; gespraechsZeit = Date.now(); } }
  function hoerSprache() { return gespraechsSprache && Date.now() - gespraechsZeit < 5 * 60 * 1000 ? gespraechsSprache : 'any'; }
  // Läuft gerade der kurze Satz "Moment, ich schau nach"? Dann wartet die Antwort, bis er fertig ist.
  let fuellerFertig = Promise.resolve();

  // ---------- Texte ----------
  $('hinweis').textContent = t.untertitelHinweis;
  $('tippenFeld').placeholder = t.tippen;
  $('bErinnerung').textContent = t.erinnerung;
  $('bSpulen').textContent = t.spulen;
  $('bInternet').textContent = t.internetAus;
  $('bNeu').textContent = t.neu;
  $('saetze').replaceChildren(...t.saetze.map((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<kbd>${i + 1}</kbd>`;
    b.append(' ' + s);
    b.addEventListener('click', () => sagSatz(s));
    return b;
  }));

  function zustand(z) {
    // Der Familie nur melden, DASS gerade geredet wird (nie was)
    if (koerper.dataset.zustand !== z) {
      fetch('/api/geraet/zustand', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zustand: z }) }).catch(() => {});
    }
    koerper.dataset.zustand = z;
    $('zustandText').textContent = { ruhe: t.sprechen, hoert: t.hoert, denkt: t.denkt, spricht: t.spricht, alarm: t.alarm }[z];
  }

  // ---------- Netz ----------
  function netzAnzeige(offline) {
    koerper.classList.toggle('offline', offline);
    $('netzText').textContent = offline ? t.ohneInternet : t.mitInternet;
    $('bInternet').textContent = offline ? t.internetAn : t.internetAus;
    $('bInternet').setAttribute('aria-pressed', String(offline));
  }

  // ---------- Partner-Plaketten: welche sind echt verbunden ----------
  function zeigePartner(s) {
    const liste = [
      ['Gradium', s.dienste.gradium], ['Gemini', s.dienste.gemini], ['Tavily', s.dienste.tavily],
      ['distil labs', s.ollama.modellDa], ['Vonage', s.dienste.vonage], ['ClickHouse', s.dienste.clickhouse],
    ];
    $('partner').replaceChildren(...liste.map(([name, ok]) => {
      const li = document.createElement('li');
      li.dataset.ok = ok ? 'ja' : 'nein';
      li.textContent = name;
      return li;
    }));
  }

  // ---------- Sprechen (Text -> Ton) ----------
  // Lange Antworten in zwei Teile schneiden: Der erste Satz klingt schon, während der Rest noch erzeugt wird.
  function teileText(text) {
    const saetze = String(text).match(/[^.!?…]+[.!?…]+["“”»«']*\s*|[^.!?…]+$/g) || [String(text)];
    let erster = '';
    let i = 0;
    while (i < saetze.length && erster.trim().length < 40) { erster += saetze[i]; i++; }
    const rest = saetze.slice(i).join('').trim();
    return [erster.trim(), rest].filter(Boolean);
  }

  // Ein Stück Text bei Gradium sprechen lassen. Ergebnis: Adresse der Tondatei oder null
  async function holeTon(text, sprache) {
    try {
      const antwort = await fetch('/api/geraet/stimme', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: sprache }),
      });
      if (antwort.status !== 200) return null;
      return URL.createObjectURL(await antwort.blob());
    } catch { return null; }
  }

  async function vorlesen(text, sprache) {
    const teile = teileText(text);
    // Beide Teile gleichzeitig bestellen, dann nacheinander abspielen
    const toene = teile.map((teil) => holeTon(teil, sprache));
    await fuellerFertig;
    zustand(koerper.dataset.zustand === 'alarm' ? 'alarm' : 'spricht');
    for (let i = 0; i < teile.length; i++) {
      const url = await toene[i];
      // Auch ohne Klick versuchen: im Pitch-Deck darf die Demo oft schon Ton abspielen
      const geklappt = url ? await spieleAb(url) : false;
      if (url) URL.revokeObjectURL(url);
      if (!geklappt) {
        // Kein Gradium-Ton: Rest mit der eingebauten Stimme des Browsers
        toene.slice(i + 1).forEach((p) => p.then((u) => u && URL.revokeObjectURL(u)));
        await browserStimme(teile.slice(i).join(' '), sprache);
        return;
      }
    }
  }

  // "Moment, ich schau kurz nach": sofort sagen, während Navia im Netz sucht
  const fuellerToene = new Map();
  async function sagFueller(text, sprache) {
    if (koerper.dataset.zustand !== 'denkt') return;
    let fertigMelden;
    fuellerFertig = new Promise((r) => { fertigMelden = r; });
    try {
      if (!fuellerToene.has(text)) fuellerToene.set(text, await holeTon(text, sprache));
      const url = fuellerToene.get(text);
      const geklappt = url ? await spieleAb(url) : false;
      if (!geklappt) await browserStimme(text, sprache);
    } finally { fertigMelden(); }
  }

  function spieleAb(url) {
    return new Promise((fertig) => {
      const ton = new Audio(url);
      ton.onended = () => fertig(true);
      ton.onerror = () => fertig(false);
      ton.play().catch(() => fertig(false));
    });
  }

  // Eingebaute Stimme des Browsers: funktioniert auch ohne Internet
  function browserStimme(text, sprache) {
    return new Promise((fertig) => {
      if (!('speechSynthesis' in window) || !audioErlaubt) return setTimeout(fertig, 1500);
      const satz = new SpeechSynthesisUtterance(text);
      satz.lang = sprache === 'de' ? 'de-DE' : 'en-GB';
      satz.rate = 1.0;
      const stimme = speechSynthesis.getVoices().find((v) => v.lang && v.lang.startsWith(sprache === 'de' ? 'de' : 'en'));
      if (stimme) satz.voice = stimme;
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
    const antwort = await fetch('/api/geraet/hoeren?lang=' + hoerSprache(), { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav });
    if (!antwort.ok) throw new Error('hoeren');
    return (await antwort.json()).text || '';
  }

  let erkennung = null;
  function hoereMitBrowser() {
    return new Promise((fertig, fehler) => {
      const Erkennung = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Erkennung) return fehler(new Error('keine Spracherkennung'));
      erkennung = new Erkennung();
      erkennung.lang = lang === 'de' ? 'de-DE' : 'en-US';
      erkennung.interimResults = false;
      let text = '';
      erkennung.onresult = (e) => { text = e.results[0][0].transcript; };
      erkennung.onend = () => fertig(text);
      erkennung.onerror = () => fertig(text);
      zustand('hoert');
      erkennung.start();
    });
  }

  // ---------- Ein Gesprächsschritt ----------
  async function verarbeite(text) {
    text = String(text || '').trim();
    if (!text) { zustand('ruhe'); return; }
    $('ingrid').hidden = false;
    $('ingridText').textContent = text;
    $('label').textContent = '';
    zustand('denkt');
    try {
      const antwort = await fetch('/api/geraet/sagen', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang }),
      });
      const d = await antwort.json();
      // Etikett mit Quelle und Millisekunden (zeigt: das Sicherheitsmodell läuft lokal)
      const quelle = d.quelle === 'lokales Modell' ? t.lokal : t.regeln;
      $('label').textContent = `${t.labels[d.absicht] || d.absicht} · ${quelle} · ${d.ms} ms`;
      $('label').dataset.label = d.absicht;
      $('naviaText').textContent = d.antwort;
      if (d.spracheSicher) merkeSprache(d.sprache);
      if (d.absicht === 'NOTFALL') zustand('alarm');
      await vorlesen(d.antwort, d.sprache);
    } catch {
      $('naviaText').textContent = '…';
    }
    if (koerper.dataset.zustand !== 'alarm') zustand('ruhe');
  }

  async function sagSatz(text) {
    audioErlaubt = true;
    if (beschaeftigt) return;
    beschaeftigt = true;
    try { await verarbeite(text); } finally { beschaeftigt = false; }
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
      if (koerper.dataset.zustand !== 'alarm') zustand('ruhe');
    }
  }

  function aufnahmeBeenden() {
    if (koerper.dataset.zustand !== 'hoert') return;
    if (modus === 'gradium') window.Aufnahme.beende();
    else if (erkennung) erkennung.stop();
  }

  // Knopf: drücken = zuhören, loslassen nach langem Halten = fertig, kurz tippen = bis zur Stille
  $('knopf').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audioErlaubt = true;
    if (koerper.dataset.zustand === 'alarm') zustand('ruhe');
    if (modus === 'tippen') { $('tippenFeld').focus(); return; }
    if (koerper.dataset.zustand === 'hoert') { aufnahmeBeenden(); return; }
    gedruecktSeit = Date.now();
    zuhoeren();
  });
  $('knopf').addEventListener('pointerup', () => {
    if (Date.now() - gedruecktSeit > 600) aufnahmeBeenden();
  });

  // Leertaste halten = sprechen; Tasten 1 bis 5 = Demo-Sätze
  document.addEventListener('keydown', (e) => {
    if (document.activeElement.tagName === 'INPUT') return;
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault();
      audioErlaubt = true;
      if (koerper.dataset.zustand === 'alarm') zustand('ruhe');
      gedruecktSeit = Date.now();
      zuhoeren();
    }
    const nr = Number(e.key);
    if (nr >= 1 && nr <= 5) sagSatz(t.saetze[nr - 1]);
  });
  document.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && document.activeElement.tagName !== 'INPUT') aufnahmeBeenden();
  });

  $('tippen').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('tippenFeld').value;
    $('tippenFeld').value = '';
    sagSatz(text);
  });

  // ---------- Demo-Knöpfe ----------
  const post = (url, daten) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten || {}) }).then((a) => a.json());
  $('bErinnerung').addEventListener('click', () => { audioErlaubt = true; post('/api/demo/erinnerung'); });
  $('bSpulen').addEventListener('click', () => post('/api/demo/vorspulen'));
  $('bInternet').addEventListener('click', async () => {
    const an = $('bInternet').getAttribute('aria-pressed') !== 'true';
    const d = await post('/api/demo/offline', { an });
    netzAnzeige(d.offline);
  });
  $('bNeu').addEventListener('click', async () => {
    await post('/api/demo/neu');
    $('ingrid').hidden = true;
    zustand('ruhe');
    begruessen();
  });

  // ---------- Live vom Server: Erinnerungen und Netzstatus ----------
  const quelle = new EventSource('/api/geraet/live');
  quelle.addEventListener('warte', (e) => {
    const { text, sprache } = JSON.parse(e.data);
    sagFueller(text, sprache);
  });
  quelle.addEventListener('sagen', async (e) => {
    const { text, sprache, grund } = JSON.parse(e.data);
    merkeSprache(sprache);
    $('ingrid').hidden = true;
    $('naviaText').textContent = text;
    if (beschaeftigt) return;
    beschaeftigt = true;
    await vorlesen(text, sprache);
    beschaeftigt = false;
    zustand('ruhe');
    // Nach einer Erinnerung direkt zuhören, damit Ingrid antworten kann
    if (modus !== 'tippen' && audioErlaubt && (grund === 'erinnerung' || grund === 'nachfrage')) zuhoeren();
  });
  quelle.addEventListener('status', (e) => netzAnzeige(JSON.parse(e.data).offline));

  // ---------- Start ----------
  let hallo = { en: '', de: '' };
  function begruessen() { $('naviaText').textContent = hallo[lang]; }

  fetch('/api/status').then((a) => a.json()).then((s) => {
    netzAnzeige(s.offline);
    zeigePartner(s);
    hallo = s.hallo;
    begruessen();
    const kannAufnehmen = navigator.mediaDevices && window.MediaRecorder;
    if (s.dienste.gradium && kannAufnehmen) modus = 'gradium';
    else if (window.SpeechRecognition || window.webkitSpeechRecognition) modus = 'browser';
    else modus = 'tippen';
  }).catch(() => {});
  zustand('ruhe');
})();
