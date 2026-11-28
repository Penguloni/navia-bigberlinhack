// Familien-App für Anna: Login mit SMS-Code, dann Ingrids Status live.

(function () {
  const $ = (id) => document.getElementById(id);
  let quelle = null;

  const uhr = (iso) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

  async function post(url, daten) {
    const antwort = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten || {}) });
    const json = await antwort.json().catch(() => ({}));
    if (!antwort.ok) throw new Error(json.fehler || 'Fehler');
    return json;
  }

  function zeige(bereich) {
    $('login').hidden = bereich !== 'login';
    $('start').hidden = bereich !== 'start';
  }

  // ---------- Login ----------
  $('nummerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('loginMeldung').textContent = '';
    try {
      const daten = await post('/api/login/start', { telefon: $('nummer').value });
      $('codeAn').textContent = daten.an;
      $('nummerForm').hidden = true;
      $('codeForm').hidden = false;
      $('code').focus();
    } catch (fehler) {
      $('loginMeldung').textContent = fehler.message;
    }
  });

  $('codeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('loginMeldung').textContent = '';
    try {
      await post('/api/login/pruefen', { code: $('code').value });
      starte();
    } catch (fehler) {
      $('loginMeldung').textContent = fehler.message;
      $('code').select();
    }
  });

  $('nochmal').addEventListener('click', () => {
    $('codeForm').hidden = true;
    $('nummerForm').hidden = false;
    $('code').value = '';
  });

  $('demoLogin').addEventListener('click', async () => {
    try { await post('/api/login/demo'); starte(); } catch (fehler) { $('loginMeldung').textContent = fehler.message; }
  });

  $('abmelden').addEventListener('click', async () => {
    await post('/api/familie/abmelden').catch(() => {});
    if (quelle) quelle.close();
    zeige('login');
  });

  // ---------- Status anzeigen ----------
  const SAETZE = {
    gut: 'geht es gut.',
    medikament: 'hat ihre Tablette noch nicht bestätigt.',
    notfall: 'braucht vielleicht Hilfe.',
  };

  const EREIGNIS = {
    medikament_genommen: 'Tablette genommen',
    erinnerung: 'Lotte hat erinnert',
    medikament_offen: 'Tablette noch offen',
    notfall: 'Notfall erkannt',
    familie_benachrichtigt: 'SMS an dich gesendet',
    notfall_erledigt: 'Alarm beendet',
  };

  function zeigeStatus(s) {
    document.body.dataset.ampel = s.ampel;
    $('lageWer').textContent = s.senior;
    $('lageSatz').textContent = SAETZE[s.ampel];
    $('erledigt').hidden = s.ampel !== 'notfall';

    if (s.ampel === 'notfall') {
      $('lageZeit').textContent = `Erkannt um ${uhr(s.notfall.zeit)} Uhr. ${s.notfall.gemeldet ? 'SMS ist raus. Ruf sie bitte an.' : 'Lotte meldet sich, sobald das Internet wieder da ist.'}`;
    } else if (s.zuletztGesprochen) {
      $('lageZeit').textContent = `Zuletzt mit Lotte geredet um ${uhr(s.zuletztGesprochen)} Uhr`;
    } else {
      $('lageZeit').textContent = 'Heute noch nicht mit Lotte geredet';
    }

    // Medikament
    $('medikamentName').textContent = s.medikament.name;
    const z = s.medikament.zustand;
    $('zeileMedikament').dataset.ok = z === 'genommen' ? 'ja' : 'nein';
    $('medikamentWert').textContent = z === 'genommen'
      ? `genommen um ${uhr(s.medikament.zeit)}`
      : z === 'spaeter' ? 'kommt später' : `offen, fällig ${s.medikament.uhrzeit}`;

    // Geredet
    $('zeileGeredet').dataset.ok = s.zuletztGesprochen ? 'ja' : 'nein';
    $('geredetWert').textContent = s.zuletztGesprochen ? `zuletzt ${uhr(s.zuletztGesprochen)}` : 'noch nicht';

    // Anstoß
    $('anstossStand').textContent = s.anstoss
      ? (s.anstoss.benutzt ? `„${s.anstoss.text}“ hat Lotte schon eingebracht.` : `Wartet: „${s.anstoss.text}“`)
      : '';

    // Verlauf: nur Labels
    $('verlauf').replaceChildren(...s.ereignisse.map((ev) => {
      const li = document.createElement('li');
      li.dataset.art = ev.art;
      const zeit = document.createElement('time');
      zeit.textContent = uhr(ev.zeit);
      li.append(zeit, ' ', EREIGNIS[ev.art] || ev.art);
      return li;
    }));
  }

  // ---------- Anstoß und Profil ----------
  $('anstossForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    await post('/api/familie/anstoss', { text: $('anstoss').value }).catch(() => {});
    $('anstoss').value = '';
  });

  $('profilForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const daten = Object.fromEntries(new FormData($('profilForm')).entries());
    await post('/api/familie/profil', daten).catch(() => {});
    $('profilForm').querySelector('button').textContent = 'Gespeichert';
    setTimeout(() => { $('profilForm').querySelector('button').textContent = 'Speichern'; }, 1500);
  });

  $('erledigt').addEventListener('click', () => post('/api/familie/notfall-erledigt').catch(() => {}));

  async function ladeProfil() {
    const antwort = await fetch('/api/familie/profil');
    if (!antwort.ok) return;
    const profil = await antwort.json();
    for (const [name, wert] of Object.entries(profil)) {
      const feld = $('profilForm').elements[name];
      if (feld) feld.value = wert;
    }
  }

  // ---------- Start ----------
  function starte() {
    zeige('start');
    ladeProfil();
    if (quelle) quelle.close();
    quelle = new EventSource('/api/familie/live');
    quelle.addEventListener('status', (e) => zeigeStatus(JSON.parse(e.data)));
    quelle.onerror = async () => {
      const ich = await fetch('/api/login/ich').then((a) => a.json()).catch(() => ({ angemeldet: true }));
      if (!ich.angemeldet) { quelle.close(); zeige('login'); }
    };
  }

  Promise.all([
    fetch('/api/login/ich').then((a) => a.json()),
    fetch('/api/status').then((a) => a.json()),
  ]).then(([ich, status]) => {
    $('demoLogin').hidden = !status.demoLogin;
    if (ich.angemeldet) starte(); else zeige('login');
  }).catch(() => zeige('login'));
})();
