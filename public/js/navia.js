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
  let gespraech = false; // läuft gerade ein Gespräch (einmal angetippt)?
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
    const text = { ruhe: t.sprechen, hoert: t.hoert, denkt: t.denkt, spricht: t.spricht, alarm: t.alarm }[z];
    $('zustandText').textContent = gespraech && z === 'hoert' ? `${text} · ${t.beenden}` : text;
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

  // Liest vor. Mit unterbrechbar=true hört Navia dabei zu: Redet Ingrid deutlich rein, hört sie auf.
  // Ergebnis: 'fertig' oder 'unterbrochen'
  async function vorlesen(text, sprache, { unterbrechbar = false } = {}) {
    const teile = teileText(text);
    // Beide Teile gleichzeitig bestellen, dann nacheinander abspielen
    const toene = teile.map((teil) => holeTon(teil, sprache));
    await fuellerFertig;
    zustand(koerper.dataset.zustand === 'alarm' ? 'alarm' : 'spricht');
    let unterbrochen = false;
    const hoerAuf = unterbrechbar && window.Aufnahme.offen()
      ? window.Aufnahme.wacheUnterbrechung(() => { unterbrochen = true; if (stoppeAktuell) stoppeAktuell(); })
      : () => {};
    try {
      for (let i = 0; i < teile.length && !unterbrochen; i++) {
        const url = await toene[i];
        if (unterbrochen) break;
        // Auch ohne Klick versuchen: im Pitch-Deck darf die Demo oft schon Ton abspielen
        const ergebnis = url ? await spieleAb(url) : 'fehler';
        if (ergebnis === 'gestoppt') { unterbrochen = true; break; }
        if (ergebnis === 'fehler') {
          // Kein Gradium-Ton: Rest mit der eingebauten Stimme des Browsers
          if ((await browserStimme(teile.slice(i).join(' '), sprache)) === 'gestoppt') unterbrochen = true;
          break;
        }
      }
    } finally {
      hoerAuf();
      stoppeAktuell = null;
      toene.forEach((p) => p.then((u) => u && URL.revokeObjectURL(u)));
    }
    return unterbrochen ? 'unterbrochen' : 'fertig';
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

  // Spielt eine Tondatei ab. Ergebnis: 'ok', 'fehler' oder 'gestoppt'
  let stoppeAktuell = null;
  function spieleAb(url) {
    return new Promise((fertig) => {
      const ton = new Audio(url);
      stoppeAktuell = () => { ton.pause(); fertig('gestoppt'); };
      ton.onended = () => fertig('ok');
      ton.onerror = () => fertig('fehler');
      ton.play().catch(() => fertig('fehler'));
    });
  }

  // Eingebaute Stimme des Browsers: funktioniert auch ohne Internet
  function browserStimme(text, sprache) {
    return new Promise((fertig) => {
      if (!('speechSynthesis' in window) || !audioErlaubt) return setTimeout(() => fertig('ok'), 1500);
      const satz = new SpeechSynthesisUtterance(text);
      satz.lang = sprache === 'de' ? 'de-DE' : 'en-GB';
      satz.rate = 1.0;
      const stimme = speechSynthesis.getVoices().find((v) => v.lang && v.lang.startsWith(sprache === 'de' ? 'de' : 'en'));
      if (stimme) satz.voice = stimme;
      stoppeAktuell = () => { speechSynthesis.cancel(); fertig('gestoppt'); };
      satz.onend = () => fertig('ok');
      satz.onerror = () => fertig('ok');
      speechSynthesis.cancel();
      speechSynthesis.speak(satz);
    });
  }

  // ---------- Hören (Ton -> Text) ----------
  // Live-Erkennung: Ton geht alle 0,12 s an den Server und von dort sofort an Gradium.
  // Ist Ingrid fertig, liegt der Text fast schon vor.
  function liveSender(id) {
    let puffer = [];
    let kette = Promise.resolve();
    let kaputt = false;
    const schicke = () => {
      if (!puffer.length) return;
      const laenge = puffer.reduce((n, t) => n + t.length, 0);
      const alles = new Int16Array(laenge);
      let o = 0;
      for (const t of puffer) { alles.set(t, o); o += t.length; }
      puffer = [];
      kette = kette
        .then(() => fetch('/api/geraet/live/ton?id=' + id, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: alles.buffer }))
        .then((a) => { if (!a.ok) kaputt = true; })
        .catch(() => { kaputt = true; });
    };
    const takt = setInterval(schicke, 120);
    return {
      puffere(pcm) { puffer.push(pcm); },
      async ende() {
        clearInterval(takt);
        schicke();
        await kette;
        if (kaputt) { this.abbrechen(); return null; }
        try {
          const a = await fetch('/api/geraet/live/ende?id=' + id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
          if (!a.ok) return null;
          return (await a.json()).text || '';
        } catch { return null; }
      },
      abbrechen() {
        clearInterval(takt);
        fetch('/api/geraet/live/ende?abbrechen=1&id=' + id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {});
      },
    };
  }

  let aktuellerSatz = null; // laufende Aufnahme (zum Abbrechen per Knopf)
  async function hoereMitGradium(mitVorlauf = false) {
    zustand('hoert');
    await window.Aufnahme.oeffne();
    let live = null;
    try {
      const a = await fetch('/api/geraet/live/start?lang=' + hoerSprache(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (a.ok) live = liveSender((await a.json()).id);
    } catch { /* dann ohne Live */ }
    aktuellerSatz = window.Aufnahme.satz({ mitVorlauf, beiStueck: live ? (pcm) => live.puffere(pcm) : null });
    const pcm = await aktuellerSatz.fertig;
    aktuellerSatz = null;
    if (!pcm) { if (live) live.abbrechen(); return ''; }
    zustand('denkt');
    if (live) {
      const text = await live.ende();
      if (text) return text;
    }
    // Ersatz: die ganze Aufnahme auf einmal schicken
    const antwort = await fetch('/api/geraet/hoeren?lang=' + hoerSprache(), { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: window.Aufnahme.zuWav(pcm) });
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
  // Ergebnis: 'fertig', 'unterbrochen', 'notfall' oder 'leer'
  async function verarbeite(text, { unterbrechbar = false } = {}) {
    text = String(text || '').trim();
    if (!text) return 'leer';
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
      if (d.absicht === 'NOTFALL') {
        zustand('alarm');
        await vorlesen(d.antwort, d.sprache);
        return 'notfall';
      }
      return await vorlesen(d.antwort, d.sprache, { unterbrechbar });
    } catch {
      $('naviaText').textContent = '…';
      return 'fertig';
    }
  }

  async function sagSatz(text) {
    audioErlaubt = true;
    if (beschaeftigt) return;
    beschaeftigt = true;
    try { await verarbeite(text); } finally {
      beschaeftigt = false;
      if (koerper.dataset.zustand !== 'alarm') zustand('ruhe');
    }
  }

  // ---------- Gespräch: einmal antippen, dann einfach hin und her reden ----------
  // Navia hört nach jeder Antwort von selbst wieder zu. Redet Ingrid deutlich rein, hört Navia auf zu sprechen.
  // Nochmal antippen beendet das Gespräch. Zweimal nichts gehört (etwa 16 Sekunden): Gespräch endet leise.
  async function hoereEinmal(mitVorlauf) {
    if (modus === 'gradium') {
      try { return await hoereMitGradium(mitVorlauf); } catch { modus = 'browser'; }
    }
    if (modus === 'browser') return hoereMitBrowser().catch(() => '');
    return '';
  }

  async function starteGespraech() {
    if (gespraech || beschaeftigt) return;
    gespraech = true;
    beschaeftigt = true;
    koerper.classList.add('gespraech');
    let leer = 0;
    let mitVorlauf = false;
    try {
      while (gespraech) {
        const text = await hoereEinmal(mitVorlauf);
        mitVorlauf = false;
        if (!gespraech) break;
        if (!text) {
          leer++;
          if (leer >= 2) break;
          continue;
        }
        leer = 0;
        const ergebnis = await verarbeite(text, { unterbrechbar: modus === 'gradium' });
        if (ergebnis === 'notfall') break; // Alarm bleibt sichtbar, Anna wird benachrichtigt
        if (ergebnis === 'unterbrochen') mitVorlauf = true; // den Anfang des Reinredens mitnehmen
      }
    } finally {
      gespraech = false;
      beschaeftigt = false;
      koerper.classList.remove('gespraech');
      if (aktuellerSatz) aktuellerSatz.abbrechen();
      window.Aufnahme.schliesse();
      if (koerper.dataset.zustand !== 'alarm') zustand('ruhe');
    }
  }

  function beendeGespraech() {
    gespraech = false;
    if (aktuellerSatz) aktuellerSatz.abbrechen();
    if (erkennung) { try { erkennung.stop(); } catch { /* egal */ } }
    if (stoppeAktuell) stoppeAktuell();
  }

  function knopfGedrueckt() {
    audioErlaubt = true;
    if (modus === 'tippen') { $('tippenFeld').focus(); return; }
    if (gespraech) { beendeGespraech(); return; }
    if (koerper.dataset.zustand === 'alarm') zustand('ruhe');
    starteGespraech();
  }

  // Knopf oder Leertaste: Gespräch starten bzw. beenden. Tasten 1 bis 5 = Demo-Sätze
  $('knopf').addEventListener('pointerdown', (e) => { e.preventDefault(); knopfGedrueckt(); });
  document.addEventListener('keydown', (e) => {
    if (document.activeElement.tagName === 'INPUT') return;
    if (e.code === 'Space' && !e.repeat) { e.preventDefault(); knopfGedrueckt(); }
    const nr = Number(e.key);
    if (nr >= 1 && nr <= 5) sagSatz(t.saetze[nr - 1]);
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
    if (modus !== 'tippen' && audioErlaubt && (grund === 'erinnerung' || grund === 'nachfrage')) starteGespraech();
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
