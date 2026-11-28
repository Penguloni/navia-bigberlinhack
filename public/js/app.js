// Familien-App für Anna: Login mit SMS-Code (Vonage Verify), dann Mamas Status live.
// Anna sieht nur Labels mit Uhrzeit, nie Gesprächsinhalte.

(function () {
  const $ = (id) => document.getElementById(id);
  const { t, lang, uhr } = window.Navia;
  let quelle = null;

  // ---------- Texte setzen (Englisch oder Deutsch) ----------
  const setze = (id, text) => { if ($(id)) $(id).textContent = text; };
  setze('tFuerFamilie', t.fuerFamilie); setze('tNummer', t.deineNummer); setze('tSenden', t.codeSenden);
  setze('tCode', t.codeAusSms); setze('tAnmelden', t.anmelden); setze('nochmal', t.andereNummer);
  setze('tZweiSchritte', t.zweiSchritte); setze('tMum', t.mum); setze('tAnrufen', t.anrufen); setze('erledigt', t.erledigt);
  setze('tGeredet', t.geredet); setze('tTablette', t.tablette); setze('tIdee', t.idee); setze('tHeute', t.heute);
  setze('tPrivat', t.privat); setze('smsApp', t.nachrichten); setze('smsJetzt', t.jetzt);
  $('abmelden').setAttribute('aria-label', t.abmelden);
  $('datum').textContent = new Date().toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  async function post(url, daten) {
    const antwort = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten || {}) });
    const json = await antwort.json().catch(() => ({}));
    if (!antwort.ok) throw new Error(json.fehler || 'Error');
    return json;
  }

  function zeige(bereich) {
    $('login').hidden = bereich !== 'login';
    $('start').hidden = bereich !== 'start';
  }

  // ---------- Login ----------
  $('nummerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('meldung').textContent = '';
    try {
      const daten = await post('/api/login/start', { telefon: $('nummer').value });
      $('nummerForm').hidden = true;
      $('codeForm').hidden = false;
      $('code').focus();
      if (daten.demoSms) zeigeSms(daten.demoSms);
    } catch (fehler) {
      $('meldung').textContent = fehler.message;
    }
  });

  // Simulierte SMS oben im Handy (nur ohne Vonage). Antippen trägt den Code ein.
  function zeigeSms(code) {
    $('smsInhalt').textContent = t.smsText(code);
    $('smsDemo').textContent = t.demoSms;
    $('sms').hidden = false;
    $('sms').onclick = () => { $('code').value = code; $('sms').hidden = true; $('code').focus(); };
  }

  $('codeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('meldung').textContent = '';
    try {
      await post('/api/login/pruefen', { code: $('code').value });
      $('sms').hidden = true;
      starte();
    } catch (fehler) {
      $('meldung').textContent = fehler.message;
      $('code').select();
    }
  });

  $('nochmal').addEventListener('click', () => {
    $('codeForm').hidden = true;
    $('nummerForm').hidden = false;
    $('code').value = '';
    $('sms').hidden = true;
  });

  $('abmelden').addEventListener('click', async () => {
    await post('/api/familie/abmelden').catch(() => {});
    if (quelle) quelle.close();
    zeige('login');
  });

  $('erledigt').addEventListener('click', () => post('/api/familie/notfall-erledigt').catch(() => {}));

  // ---------- Status anzeigen ----------
  function zeigeStatus(s) {
    document.body.dataset.ampel = s.ampel;
    const titel = { gut: t.allesGut, tablette: t.tabletteOffen, notfall: t.hilfe, still: t.still };
    $('lageTitel').textContent = titel[s.ampel];

    if (s.ampel === 'notfall') $('lageSatz').textContent = t.notfallSatz(uhr(s.notfall.zeit), s.notfall.gemeldet);
    else if (s.ampel === 'tablette') $('lageSatz').textContent = t.tabletteSatz(uhr(s.medikament.ersteErinnerung || new Date().toISOString()));
    else if (s.zuletztGesprochen) $('lageSatz').textContent = t.zuletzt(uhr(s.zuletztGesprochen));
    else $('lageSatz').textContent = t.nochNichtGeredet;

    // Knopf "Mama anrufen" (nur im Notfall und wenn Ingrids Nummer hinterlegt ist)
    $('anrufen').hidden = s.ampel !== 'notfall';
    if (s.seniorTelefon) $('anrufen').href = 'tel:' + s.seniorTelefon;
    $('erledigt').hidden = s.ampel !== 'notfall';

    $('geredet').textContent = s.zuletztGesprochen ? uhr(s.zuletztGesprochen) : '–';
    $('tabletteWert').textContent = s.medikament.zustand === 'genommen' ? uhr(s.medikament.zeit) : t.offen;
    $('idee').textContent = s.idee[lang];

    // Zeitleiste: nur Labels mit Uhrzeit
    $('verlauf').replaceChildren(...s.ereignisse.map((ev) => {
      const li = document.createElement('li');
      li.dataset.art = ev.art;
      const zeit = document.createElement('time');
      zeit.textContent = uhr(ev.zeit);
      const was = document.createElement('span');
      was.textContent = t.ereignis[ev.art] || ev.art;
      li.append(zeit, was);
      return li;
    }));
  }

  // ---------- Start ----------
  function starte() {
    zeige('start');
    if (quelle) quelle.close();
    quelle = new EventSource('/api/familie/live');
    quelle.addEventListener('status', (e) => zeigeStatus(JSON.parse(e.data)));
    quelle.onerror = async () => {
      const ich = await fetch('/api/login/ich').then((a) => a.json()).catch(() => ({ angemeldet: true }));
      if (!ich.angemeldet) { quelle.close(); zeige('login'); }
    };
  }

  fetch('/api/login/ich').then((a) => a.json()).then(async (ich) => {
    if (ich.angemeldet) return starte();
    // Pitch-Laptop: ohne SMS direkt öffnen, wenn so eingestellt
    if (ich.lokal) { try { await post('/api/login/lokal'); return starte(); } catch { /* weiter zum Login */ } }
    zeige('login');
  }).catch(() => zeige('login'));
})();
