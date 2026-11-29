// Das Gerät bei Ingrid: zuhören, verstehen lassen, antworten, vorlesen.
// Zustände (body[data-zustand]): ruhe, hoert, denkt, spricht, alarm
// Bedienung: Knopf drücken und halten (oder Leertaste halten), sprechen, loslassen.
// Kurz tippen geht auch: dann stoppt die Aufnahme bei Stille von selbst.

(function () {
  const $ = (id) => document.getElementById(id);
  const { t, lang } = window.Navia;
  const koerper = document.body;
  // Helle Variante für das Pitch-Deck: /navia?thema=creme (feste Werte, nichts von außen übernehmen)
  if (new URLSearchParams(location.search).get('thema') === 'creme') koerper.classList.add('thema-creme');
  let modus = 'gradium'; // gradium | browser | tippen
  let beschaeftigt = false;
  // Browser spielen Ton erst nach der ersten Berührung ab. Jeder Klick oder Tastendruck auf dem Gerät schaltet ihn frei.
  let audioErlaubt = !!(navigator.userActivation && navigator.userActivation.hasBeenActive);
  const tonFrei = () => { audioErlaubt = true; };
  window.addEventListener('pointerdown', tonFrei);
  window.addEventListener('keydown', tonFrei);
  let gespraech = false; // läuft gerade ein Gespräch (einmal angetippt)?
  // Sprache der Spracherkennung: fest die des Geräts (Englisch, mit ?lang=de Deutsch).
  // Mit fester Sprache erkennt Gradium deutlich genauer als mit "selbst erkennen".
  function hoerSprache() { return lang === 'de' ? 'de' : 'en'; }
  // Läuft gerade der kurze Satz "Moment, ich schau nach"? Dann wartet die Antwort, bis er fertig ist.
  let fuellerFertig = Promise.resolve();

  // ---------- Texte ----------
  // Schlichte Bühnen-Ansicht: nur Gerät, Gespräch und der große Internet-Schalter.
  // Die Demo-Sätze gibt es nur noch als Notfall-Tasten 1 bis 5 (unsichtbar), falls das Mikrofon streikt.
  $('bErinnerung').textContent = t.erinnerung;
  $('bNeu').textContent = t.neu;
  $('internetTitel').textContent = t.internet;
  $('offlineTitel').textContent = t.offlineTitel;
  $('offlineText').textContent = t.offlineText;

  function zustand(z) {
    // Suchklang läuft nur, solange Navia nachdenkt bzw. sucht
    if (z !== 'denkt') stoppeSuchKlang();
    // Der Familie nur melden, DASS gerade geredet wird (nie was)
    if (koerper.dataset.zustand !== z) {
      fetch('/api/geraet/zustand', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zustand: z }) }).catch(() => {});
    }
    koerper.dataset.zustand = z;
    const text = { ruhe: t.sprechen, hoert: t.hoert, denkt: t.denkt, spricht: t.spricht, alarm: t.alarm }[z];
    $('zustandText').textContent = gespraech && z === 'hoert' ? `${text} · ${t.beenden}` : text;
  }

  // ---------- Netz ----------
  let offlineJetzt = false;
  function netzAnzeige(offline) {
    offlineJetzt = Boolean(offline);
    koerper.classList.toggle('offline', offlineJetzt);
    $('bInternet').setAttribute('aria-checked', String(!offlineJetzt));
    $('internetZustand').textContent = offlineJetzt ? t.aus : t.an;
  }

  // ---------- Partner-Plaketten: welche sind echt verbunden ----------
  function zeigePartner(s) {
    if (!$('partner')) return; // in der schlichten Bühnen-Ansicht ausgeblendet
    const liste = [
      ['Gradium', s.dienste.gradium], ['Gemini', s.dienste.gemini], ['Tavily', s.dienste.tavily],
      ['distil labs', s.ollama.modellDa], ['Vonage', s.dienste.vonage],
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

  // Sanfter Gong (zwei weiche Töne), bevor Navia von selbst an die Tabletten erinnert
  async function gong() {
    let ctx;
    try { ctx = tonKontext(); } catch { return; }
    if (ctx.state !== 'running') return;
    zustand('spricht');
    const start = ctx.currentTime + 0.05;
    [[659.25, 0], [880, 0.32]].forEach(([frequenz, versatz]) => {
      for (const [faktor, laut] of [[1, 0.22], [2, 0.05], [3, 0.02]]) { // Grundton plus leise Obertöne = Glockenklang
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = frequenz * faktor;
        g.gain.setValueAtTime(0, start + versatz);
        g.gain.linearRampToValueAtTime(laut, start + versatz + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, start + versatz + 1.6);
        o.connect(g); g.connect(ctx.destination);
        o.start(start + versatz); o.stop(start + versatz + 1.7);
      }
    });
    await new Promise((r) => setTimeout(r, 1300));
  }

  // Ruhiger Suchklang: leise, weiche Töne (wie ein Glockenspiel in der Ferne), solange Navia im Netz sucht.
  // So weiß Ingrid, dass etwas passiert, ohne dass es nervt. Hört sofort auf, wenn die Antwort kommt.
  let suchKlangStopp = null;
  function starteSuchKlang() {
    if (suchKlangStopp) return;
    let ctx;
    try { ctx = tonKontext(); } catch { return; }
    if (ctx.state !== 'running') return;
    const gesamt = ctx.createGain();
    gesamt.gain.setValueAtTime(0, ctx.currentTime);
    gesamt.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.6);
    // Weicher machen: hohe Anteile dämpfen
    const weich = ctx.createBiquadFilter();
    weich.type = 'lowpass';
    weich.frequency.value = 1800;
    weich.connect(gesamt);
    gesamt.connect(ctx.destination);
    const noten = [659.25, 783.99, 880, 783.99, 587.33, 659.25]; // E G A G D E: ruhig, ohne Spannung
    let nr = 0;
    let naechste = ctx.currentTime + 0.15;
    function ton(frequenz, zeit) {
      for (const [faktor, laut] of [[1, 0.035], [2, 0.008]]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = frequenz * faktor;
        g.gain.setValueAtTime(0, zeit);
        g.gain.linearRampToValueAtTime(laut, zeit + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, zeit + 1.4);
        o.connect(g); g.connect(weich);
        o.start(zeit); o.stop(zeit + 1.5);
      }
    }
    const takt = setInterval(() => {
      while (naechste < ctx.currentTime + 0.4) { ton(noten[nr++ % noten.length], naechste); naechste += 0.7; }
    }, 120);
    suchKlangStopp = () => {
      clearInterval(takt);
      const jetzt = ctx.currentTime;
      gesamt.gain.cancelScheduledValues(jetzt);
      gesamt.gain.setValueAtTime(gesamt.gain.value, jetzt);
      gesamt.gain.linearRampToValueAtTime(0, jetzt + 0.3);
      setTimeout(() => { try { gesamt.disconnect(); } catch { /* egal */ } }, 1800);
      suchKlangStopp = null;
    };
  }
  function stoppeSuchKlang() { if (suchKlangStopp) suchKlangStopp(); }

  // ---------- Stimme als Strom ----------
  // Der Server schickt Navias Stimme in kleinen Stücken, während Gradium sie noch erzeugt.
  // Jedes Stück wird sofort hinter das vorige gelegt: Navia fängt nach einer Viertelsekunde an zu sprechen.
  let wiedergabe = null;
  let ausgabe = null; // misst, wie laut Navia gerade selbst spricht
  function tonKontext() {
    if (!wiedergabe) {
      wiedergabe = new (window.AudioContext || window.webkitAudioContext)();
      ausgabe = wiedergabe.createAnalyser();
      ausgabe.fftSize = 1024;
      ausgabe.connect(wiedergabe.destination);
    }
    if (wiedergabe.state === 'suspended') wiedergabe.resume().catch(() => {});
    return wiedergabe;
  }
  // Lautstärke der eigenen Stimme, mit kurzem Nachhall (das Echo kommt etwas später im Mikrofon an).
  // Die Aufnahme vergleicht damit: Ist das Mikrofon nur so laut wie das Echo, redet niemand rein.
  let ausgabeSpitze = 0;
  let ausgabeZeit = 0;
  const ausgabeWerte = new Float32Array(1024);
  window.NaviaAusgabe = {
    pegel() {
      if (!ausgabe) return null;
      ausgabe.getFloatTimeDomainData(ausgabeWerte);
      let summe = 0;
      for (let i = 0; i < ausgabeWerte.length; i++) summe += ausgabeWerte[i] * ausgabeWerte[i];
      const jetzt = Math.sqrt(summe / ausgabeWerte.length);
      // Spitze fällt in etwa 0,3 Sekunden auf die Hälfte
      const vergangen = Math.max(0, performance.now() - ausgabeZeit);
      ausgabeZeit = performance.now();
      ausgabeSpitze = Math.max(jetzt, ausgabeSpitze * Math.pow(0.5, vergangen / 300));
      return ausgabeSpitze;
    },
  };
  // Ergebnis: 'ok', 'fehler' (kein Ton bekommen) oder 'gestoppt'
  async function spieleStrom(daten) {
    let ctx;
    try { ctx = tonKontext(); } catch { return 'fehler'; }
    const abbruch = new AbortController();
    const quellen = [];
    let gestoppt = false;
    let aufwachen = null;
    stoppeAktuell = () => {
      gestoppt = true;
      abbruch.abort();
      quellen.forEach((q) => { try { q.stop(); } catch { /* egal */ } });
      if (aufwachen) aufwachen();
    };
    let antwort;
    try {
      antwort = await fetch('/api/geraet/ton', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten), signal: abbruch.signal });
    } catch { return gestoppt ? 'gestoppt' : 'fehler'; }
    if (antwort.status !== 200 || !antwort.body) return gestoppt ? 'gestoppt' : 'fehler';
    const rate = Number(antwort.headers.get('X-Rate')) || 48000;
    const leser = antwort.body.getReader();
    let zeit = 0;
    let rest = null; // ein einzelnes Byte, das zum nächsten Stück gehört
    let irgendwas = false;
    while (!gestoppt) {
      let teil;
      try { teil = await leser.read(); } catch { break; }
      if (teil.done) break;
      let bytes = teil.value;
      if (rest) { const z = new Uint8Array(rest.length + bytes.length); z.set(rest); z.set(bytes, rest.length); bytes = z; rest = null; }
      const nutzbar = bytes.length - (bytes.length % 2);
      if (nutzbar < bytes.length) rest = bytes.slice(nutzbar);
      if (!nutzbar) continue;
      const werte = new Int16Array(bytes.slice(0, nutzbar).buffer);
      const puffer = ctx.createBuffer(1, werte.length, rate);
      const kanal = puffer.getChannelData(0);
      for (let i = 0; i < werte.length; i++) kanal[i] = werte[i] / 32768;
      const q = ctx.createBufferSource();
      q.buffer = puffer;
      q.connect(ausgabe || ctx.destination);
      // Erstes Stück mit kleinem Vorlauf, danach lückenlos dahinter
      if (!irgendwas) { zeit = ctx.currentTime + 0.08; irgendwas = true; } else if (zeit < ctx.currentTime + 0.02) zeit = ctx.currentTime + 0.05;
      q.start(zeit);
      zeit += puffer.duration;
      quellen.push(q);
    }
    if (gestoppt) return 'gestoppt';
    if (!irgendwas) return 'fehler';
    // Warten, bis das letzte Stück zu Ende gespielt ist (oder jemand reinredet)
    await new Promise((fertig) => {
      aufwachen = fertig;
      setTimeout(fertig, Math.max(0, (zeit - ctx.currentTime) * 1000) + 40);
    });
    return gestoppt ? 'gestoppt' : 'ok';
  }

  // Liest vor. Mit unterbrechbar=true hört Navia dabei zu: Redet Ingrid deutlich rein, hört sie auf.
  // tonId: Ton, den der Server schon erzeugt (schnellster Weg). Ergebnis: 'fertig' oder 'unterbrochen'
  async function vorlesen(text, sprache, { unterbrechbar = false, tonId = null } = {}) {
    await fuellerFertig;
    zustand(koerper.dataset.zustand === 'alarm' ? 'alarm' : 'spricht');
    let unterbrochen = false;
    const hoerAuf = unterbrechbar && window.Aufnahme.offen()
      ? window.Aufnahme.wacheUnterbrechung(() => { unterbrochen = true; if (stoppeAktuell) stoppeAktuell(); })
      : () => {};
    // 1. Weg: Stimme als Strom
    if (audioErlaubt) {
      const ergebnis = await spieleStrom(tonId ? { id: tonId } : { text, lang: sprache });
      if (ergebnis !== 'fehler') {
        hoerAuf();
        stoppeAktuell = null;
        return ergebnis === 'gestoppt' || unterbrochen ? 'unterbrochen' : 'fertig';
      }
    }
    // 2. Weg (Ersatz): ganze Tondateien, zur Not die Stimme des Browsers
    const teile = teileText(text);
    const toene = teile.map((teil) => holeTon(teil, sprache));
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
      const ergebnis = audioErlaubt ? await spieleStrom({ text, lang: sprache }) : 'fehler';
      if (ergebnis === 'fehler') {
        if (!fuellerToene.has(text)) fuellerToene.set(text, await holeTon(text, sprache));
        const url = fuellerToene.get(text);
        const geklappt = url ? (await spieleAb(url)) === 'ok' : false;
        if (!geklappt) await browserStimme(text, sprache);
      }
    } finally {
      fertigMelden();
      // Sucht Navia noch? Dann leise Suchtöne, bis die Antwort da ist
      if (koerper.dataset.zustand === 'denkt') starteSuchKlang();
    }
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
      satz.lang = sprache === 'de' ? 'de-DE' : 'en-US';
      satz.rate = 1.05;
      const stimmen = speechSynthesis.getVoices();
      // Am natürlichsten klingen die "Natural"-Stimmen (Edge) und die Google-Stimmen (Chrome)
      const passend = stimmen.filter((v) => v.lang === satz.lang || v.lang.replace('_', '-') === satz.lang);
      const stimme = passend.find((v) => /natural/i.test(v.name) && /aria|jenny|ava|emma|katja|amala|seraphina/i.test(v.name))
        || passend.find((v) => /natural/i.test(v.name))
        || passend.find((v) => /google/i.test(v.name))
        || passend[0]
        || stimmen.find((v) => v.lang && v.lang.startsWith(sprache === 'de' ? 'de' : 'en'));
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
  function liveSender(id, beiZustand = () => {}) {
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
        .then(async (a) => { if (!a.ok) { kaputt = true; return; } beiZustand(await a.json()); })
        .catch(() => { kaputt = true; });
    };
    const takt = setInterval(schicke, 100);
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
    // Erst das Mikrofon öffnen, dann "Ich höre zu" zeigen: sonst gehen die ersten Wörter verloren
    await window.Aufnahme.oeffne();
    const abNr = window.Aufnahme.jetzt(); // ab hier zählt alles, auch während Gradium noch verbindet
    zustand('hoert');
    let live = null;
    let satz = null;
    // Gradium meldet bei jedem Tonstück: Wörter gehört? Satz zu Ende?
    const beiZustand = (z) => {
      if (!satz) return;
      if (z.vad) satz.setzeStille(2500); // Satzende-Erkennung läuft: Denkpausen nicht mehr abschneiden
      if (z.woerter) satz.gehoert();
      if (z.ende) satz.beende(true);
    };
    try {
      const a = await fetch('/api/geraet/live/start?lang=' + hoerSprache(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      if (a.ok) live = liveSender((await a.json()).id, beiZustand);
    } catch { /* dann ohne Live */ }
    satz = window.Aufnahme.satz({ mitVorlauf, abNr, beiStueck: live ? (pcm) => live.puffere(pcm) : null, stilleMs: live ? 1800 : 1500 });
    aktuellerSatz = satz;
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
    if (antwort.status === 503 && /guthaben/.test(await antwort.clone().text())) { gradiumLeer = true; throw new Error('kein guthaben'); }
    if (!antwort.ok) throw new Error('hoeren');
    return (await antwort.json()).text || '';
  }

  let erkennung = null;
  let browserCloud = false; // aus /api/status (BROWSER_CLOUD=ja in schluessel.txt)
  let lokalGeht = true; // Chrome kann Sprache auch auf dem Gerät erkennen, wenn das Sprachpaket da ist
  function hoereMitBrowser(aufDemGeraet = false) {
    return new Promise((fertig, fehler) => {
      const Erkennung = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Erkennung) return fehler(new Error('keine Spracherkennung'));
      erkennung = new Erkennung();
      erkennung.lang = lang === 'de' ? 'de-DE' : 'en-US';
      const lokal = aufDemGeraet && lokalGeht && 'processLocally' in erkennung;
      if (lokal) erkennung.processLocally = true;
      // Nicht still in die Cloud des Browsers: ohne Erkennung auf dem Gerät nur, wenn BROWSER_CLOUD=ja gesetzt ist
      if (!lokal && !browserCloud) return fehler(new Error('keine Erkennung auf dem Gerät'));
      // Weiterhören über Pausen hinweg und alle Teile zusammensetzen (nicht nur das erste Stück)
      erkennung.continuous = true;
      erkennung.interimResults = true;
      let text = '';
      let ruhe = null;
      const fertigNachRuhe = () => { clearTimeout(ruhe); ruhe = setTimeout(() => { try { erkennung.stop(); } catch { /* egal */ } }, 1800); };
      erkennung.onresult = (e) => {
        text = Array.from(e.results).map((r) => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
        fertigNachRuhe();
      };
      erkennung.onend = () => { clearTimeout(ruhe); fertig(text); };
      erkennung.onerror = (e) => {
        clearTimeout(ruhe);
        // Sprachpaket fehlt: nächstes Mal ohne "auf dem Gerät"
        if (lokal && e && /language-not-supported|not-allowed|service-not-allowed/.test(e.error || '')) { lokalGeht = false; return fertig(hoereMitBrowser(false)); }
        fertig(text);
      };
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
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, lang: hoerSprache() }),
      });
      const d = await antwort.json();
      // Etikett mit Quelle und Millisekunden (zeigt: das Sicherheitsmodell läuft lokal)
      const quelle = d.quelle === 'lokales Modell' ? t.lokal : t.regeln;
      $('label').textContent = `${t.labels[d.absicht] || d.absicht} · ${quelle} · ${d.ms} ms`;
      $('label').dataset.label = d.absicht;
      $('naviaText').textContent = d.antwort;
      if (d.absicht === 'NOTFALL') {
        zustand('alarm');
        await vorlesen(d.antwort, d.sprache, { tonId: d.tonId });
        return 'notfall';
      }
      return await vorlesen(d.antwort, d.sprache, { unterbrechbar, tonId: d.tonId });
    } catch {
      $('naviaText').textContent = '…';
      return 'fertig';
    }
  }

  async function sagSatz(text) {
    audioErlaubt = true;
    try { tonKontext(); } catch { /* egal */ }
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
  let gradiumFehler = 0;
  let gradiumLeer = false; // Gradium-Guthaben leer: sofort die Erkennung des Browsers nehmen
  async function hoereEinmal(mitVorlauf) {
    if (modus === 'gradium' && gradiumLeer && (window.SpeechRecognition || window.webkitSpeechRecognition)) modus = 'browser';
    // Ohne Internet: Gradium ist weg, also gleich die Erkennung des Browsers (möglichst auf dem Gerät)
    if (offlineJetzt && (window.SpeechRecognition || window.webkitSpeechRecognition)) {
      return hoereMitBrowser(true).catch(() => '');
    }
    if (modus === 'gradium') {
      try { const text = await hoereMitGradium(mitVorlauf); gradiumFehler = 0; return text; } catch {
        // Gradium antwortet nicht: den Satz nicht einfach fallen lassen (es könnte ein Notfall sein).
        // Sofort mit der Erkennung des Browsers weiterhören, möglichst auf dem Gerät. Ingrid sieht, dass Navia zuhört.
        gradiumFehler++;
        if (gradiumFehler >= 3 || gradiumLeer) modus = 'browser';
        if (window.SpeechRecognition || window.webkitSpeechRecognition) { zustand('hoert'); return hoereMitBrowser(true).catch(() => ''); }
        return '';
      }
    }
    // Erkennung des Browsers: zuerst auf dem Gerät (ohne Cloud), nur ohne Sprachpaket über den Dienst des Browsers
    if (modus === 'browser') return hoereMitBrowser(true).catch(() => '');
    return '';
  }

  // Erinnerung, die mitten in ein Gespräch fällt: wird vor dem nächsten Zuhören gesprochen
  let wartendeAnsage = null;

  async function starteGespraech() {
    if (gespraech || beschaeftigt) return;
    gespraech = true;
    beschaeftigt = true;
    koerper.classList.add('gespraech');
    let leer = 0;
    let mitVorlauf = false;
    try {
      while (gespraech) {
        if (wartendeAnsage) {
          const a = wartendeAnsage;
          wartendeAnsage = null;
          $('ingrid').hidden = true;
          $('naviaText').textContent = a.text;
          if (a.grund === 'notfall') { zustand('alarm'); await vorlesen(a.text, a.sprache); break; } // keine Antwort auf die Rückfrage: Alarm
          if (a.grund === 'erinnerung' || a.grund === 'nachfrage' || a.grund === 'termin') await gong();
          // Nachrichten von Anna immer ganz vorlesen: ein Geräusch im Raum soll sie nicht abschneiden
          await vorlesen(a.text, a.sprache, { unterbrechbar: modus === 'gradium' && a.grund !== 'nachricht' });
          leer = 0;
        }
        const text = await hoereEinmal(mitVorlauf);
        mitVorlauf = false;
        if (!gespraech) break;
        if (!text && wartendeAnsage) continue; // Zuhören wurde für die Erinnerung abgebrochen
        if (!text) {
          leer++;
          if (leer >= 2) break;
          continue;
        }
        leer = 0;
        const ergebnis = await verarbeite(text, { unterbrechbar: modus === 'gradium' });
        if (ergebnis === 'notfall') break; // Alarm bleibt sichtbar, Anna wird benachrichtigt
        if (ergebnis === 'unterbrochen') mitVorlauf = !knopfUnterbrochen; // den Anfang des Reinredens mitnehmen
        knopfUnterbrochen = false;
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

  let knopfUnterbrochen = false; // Navia wurde per Knopf unterbrochen (dann ohne Vorlauf zuhören: der wäre nur ihr eigenes Echo)
  function knopfGedrueckt() {
    audioErlaubt = true;
    try { tonKontext(); } catch { /* egal */ }
    if (gespraech) {
      // Navia spricht gerade: Knopf heißt "Stopp, jetzt rede ich". Sie hört sofort auf und hört zu, statt das Gespräch zu beenden.
      if (koerper.dataset.zustand === 'spricht' && stoppeAktuell) { knopfUnterbrochen = true; stoppeAktuell(); return; }
      beendeGespraech();
      return;
    }
    if (koerper.dataset.zustand === 'alarm') zustand('ruhe');
    starteGespraech();
  }

  // Knopf oder Leertaste: Gespräch starten bzw. beenden. Tasten 1 bis 7 = Demo-Sätze (6 = Ja, 7 = Nein auf die Rückfrage)
  $('knopf').addEventListener('pointerdown', (e) => { e.preventDefault(); knopfGedrueckt(); });
  document.addEventListener('keydown', (e) => {
    if (document.activeElement.tagName === 'INPUT') return;
    if (e.code === 'Space' && !e.repeat) { e.preventDefault(); knopfGedrueckt(); }
    const nr = Number(e.key);
    if (nr >= 1 && nr <= t.saetze.length) sagSatz(t.saetze[nr - 1]);
  });


  // ---------- Demo-Knöpfe ----------
  const post = (url, daten) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten || {}) }).then((a) => a.json());
  $('bErinnerung').addEventListener('click', () => { audioErlaubt = true; post('/api/demo/erinnerung'); });
  $('bInternet').addEventListener('click', async () => {
    const d = await post('/api/demo/offline', { an: !offlineJetzt });
    netzAnzeige(d.offline);
  });
  $('bNeu').addEventListener('click', async () => {
    await post('/api/demo/neu');
    $('ingrid').hidden = true;
    zustand('ruhe');
    begruessen();
  });

  // ---------- Live vom Server: Erinnerungen und Netzstatus ----------
  const quelle = new EventSource('/api/geraet/live?lang=' + hoerSprache());
  quelle.addEventListener('warte', (e) => {
    const { text, sprache } = JSON.parse(e.data);
    sagFueller(text, sprache);
  });
  quelle.addEventListener('sagen', async (e) => {
    const { text, sprache, grund } = JSON.parse(e.data);
    // Läuft gerade ein Gespräch: Zuhören kurz unterbrechen, Erinnerung sagen, dann weiter
    if (gespraech) {
      wartendeAnsage = { text, sprache, grund };
      if (koerper.dataset.zustand === 'hoert') {
        if (aktuellerSatz) aktuellerSatz.abbrechen();
        if (erkennung) { try { erkennung.stop(); } catch { /* egal */ } }
      }
      return;
    }
    $('ingrid').hidden = true;
    $('naviaText').textContent = text;
    if (grund === 'notfall') zustand('alarm'); // keine Antwort auf die Rückfrage: Alarm sichtbar machen
    if (beschaeftigt) return;
    beschaeftigt = true;
    // Erinnerung: erst ein sanfter Gong, dann spricht Navia von selbst
    if (grund === 'erinnerung' || grund === 'nachfrage' || grund === 'termin') await gong();
    await vorlesen(text, sprache);
    beschaeftigt = false;
    if (grund !== 'notfall') zustand('ruhe');
    // Nach einer Erinnerung direkt zuhören, damit Ingrid antworten kann
    if (modus !== 'tippen' && audioErlaubt && (grund === 'erinnerung' || grund === 'nachfrage' || grund === 'termin')) starteGespraech();
  });
  quelle.addEventListener('status', (e) => netzAnzeige(JSON.parse(e.data).offline));

  // ---------- Start ----------
  let hallo = { en: '', de: '' };
  function begruessen() { $('naviaText').textContent = hallo[lang]; }

  fetch('/api/status').then((a) => a.json()).then((s) => {
    netzAnzeige(s.offline);
    browserCloud = Boolean(s.browserCloud);
    zeigePartner(s);
    hallo = s.hallo;
    begruessen();
    const kannAufnehmen = navigator.mediaDevices && window.MediaRecorder;
    gradiumLeer = Boolean(s.gradiumLeer);
    if (s.dienste.gradium && kannAufnehmen && !gradiumLeer) modus = 'gradium';
    else if (window.SpeechRecognition || window.webkitSpeechRecognition) modus = 'browser';
    else modus = 'tippen';
  }).catch(() => {});
  // Jede Minute nachsehen, ob Gradium wieder Guthaben hat (dann zurück zur guten Erkennung)
  setInterval(() => {
    fetch('/api/status').then((a) => a.json()).then((s) => {
      gradiumLeer = Boolean(s.gradiumLeer);
      if (!gradiumLeer && modus === 'browser' && s.dienste.gradium && navigator.mediaDevices) { modus = 'gradium'; gradiumFehler = 0; }
    }).catch(() => {});
  }, 60000);
  zustand('ruhe');
})();

// Oma-Test über den geheimen Link: Demo-Knöpfe ausblenden und den Namen der echten Person zeigen
(function () {
  if (new URLSearchParams(location.search).get('gast') === '1') {
    for (const id of ['bNeu', 'leiste']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; }
  }
  fetch('/api/status').then((a) => a.json()).then((s) => {
    const wer = document.querySelector('#ingrid .wer');
    if (wer && s.senior) wer.textContent = s.senior;
  }).catch(() => {});
})();
