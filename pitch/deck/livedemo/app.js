// Familien-App: 2FA-Login, danach alle 3 Sekunden den Status holen.
(function () {
  'use strict';
  const $ = s => document.querySelector(s);

  // ---------- Icons (Lucide, ISC-Lizenz) ----------
  const ICONS = {
    'message-circle': '<path d="M2.992 16.342a2 2 0 0 1 .094 1.167l-1.065 3.29a1 1 0 0 0 1.236 1.168l3.413-.998a2 2 0 0 1 1.099.092 10 10 0 1 0-4.777-4.719"/>',
    'pill': '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
    'phone': '<path d="M13.832 16.568a1 1 0 0 0 1.213-.303l.355-.465A2 2 0 0 1 17 15h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2A18 18 0 0 1 2 4a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v3a2 2 0 0 1-.8 1.6l-.468.351a1 1 0 0 0-.292 1.233 14 14 0 0 0 6.392 6.384"/>',
    'lock': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    'log-out': '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
    'lightbulb': '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    'check': '<path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/>',
    'alert': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    'moon': '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>'
  };
  function icon(el, name) {
    el.dataset.i = name;
    // Ohne innerHTML: als XML lesen (führt nichts aus) und das fertige SVG einsetzen
    const xml = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || '') + '</svg>';
    el.replaceChildren(document.importNode(new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement, true));
  }
  document.querySelectorAll('.ico[data-i]').forEach(el => icon(el, el.dataset.i));

  // ---------- Am Laptop im Handy-Rahmen zeigen (nicht in der Demo-Ansicht, die hat ihren eigenen Rahmen) ----------
  const istInstalliert = matchMedia('(display-mode: standalone)').matches;
  if (window.top === window && !istInstalliert && innerWidth > 700) document.documentElement.classList.add('rahmen');
  const uhrzeit = () => { $('#uhrzeit').textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
  uhrzeit(); setInterval(uhrzeit, 15000);

  // Als App installierbar (PWA)
  if ('serviceWorker' in navigator && !window.NAVIA_MOCK) navigator.serviceWorker.register('/app/sw.js').catch(() => {});
  // Speicher kann im Artefakt fehlen: dann nur im Arbeitsspeicher
  const speicher = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }, weg: k => { try { localStorage.removeItem(k); } catch (e) {} } };

  // Angemeldet bleiben, auch nach dem Neuladen (localStorage statt sessionStorage)
  let requestId = null, token = window.NAVIA_MOCK ? null : speicher.get('navia-token'), letzterNotfall = null;
  const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const uhr = iso => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  function meldung(t, ok) { const m = $('#meldung'); m.textContent = t || ''; m.classList.toggle('ok', !!ok); }

  // ---------- Login ----------
  $('#schritt1').addEventListener('submit', async e => {
    e.preventDefault(); meldung('Sending code …', true);
    const r = await post('/api/login/start', { telefon: $('#telefon').value });
    const d = await r.json();
    if (!r.ok) return meldung(d.fehler);
    requestId = d.requestId;
    $('#schritt1').hidden = true; $('#schritt2').hidden = false; $('#code').focus();
    meldung(d.demo ? '' : 'Code is on its way.', true);
    // Demo-Modus ohne Vonage-Schlüssel: Die SMS wird im Handy simuliert
    if (d.demoSms) setTimeout(() => zeigeSms(d.demoSms), 1200);
  });
  function zeigeSms(code) {
    const sms = $('#sms');
    $('#smsText').textContent = `Your Navia code: ${code}. Don’t share it.`;
    sms.hidden = false;
    if (navigator.vibrate) navigator.vibrate(120);
    sms.onclick = () => { $('#code').value = code; sms.hidden = true; $('#schritt2').requestSubmit(); };
    setTimeout(() => { sms.hidden = true; }, 15000);
  }
  $('#schritt2').addEventListener('submit', async e => {
    e.preventDefault();
    const r = await post('/api/login/pruefen', { requestId, code: $('#code').value });
    const d = await r.json();
    if (!r.ok) return meldung(d.fehler);
    $('#sms').hidden = true;
    token = d.token; speicher.set('navia-token', token); zeigeHeute();
  });
  $('#zurueck').addEventListener('click', () => { $('#schritt2').hidden = true; $('#schritt1').hidden = false; $('#sms').hidden = true; meldung(''); });
  $('#abmelden').addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST', headers: { 'x-navia-token': token } });
    speicher.weg('navia-token'); token = null; location.reload();
  });

  // ---------- Heute ----------
  const TEXT = { GEREDET: 'Talked with Navia', TABLETTE_GENOMMEN: 'Medication taken', NOCH_NICHT: 'Medication postponed', TABLETTE_OFFEN: 'Medication still open after 60 min', NOTFALL: 'Emergency detected', ANRUF: 'Navia called you' };

  // Der große Zustand oben: Notfall > Tablette offen > alles gut > noch nichts
  function held(zustand, ico, titel, text) {
    const h = $('#held');
    if (h.dataset.zustand !== zustand) { h.dataset.zustand = zustand; icon($('#heldIco'), ico); }
    $('#heldTitel').textContent = titel; $('#heldText').textContent = text;
    $('#anrufen').hidden = zustand !== 'alarm';
  }
  function chip(el, klasse, wert) { el.classList.remove('ok', 'warn'); if (klasse) el.classList.add(klasse); el.querySelector('b').textContent = wert; }

  async function lade() {
    const r = await fetch('/api/status', { headers: { 'x-navia-token': token } });
    if (r.status === 401) { speicher.weg('navia-token'); token = null; return direktAnmelden(); }
    const d = await r.json();

    const tabletteOk = d.tablette && (!d.tabletteOffen || d.tablette.zeit > d.tabletteOffen.zeit);
    chip($('#cGeredet'), d.geredet ? 'ok' : '', d.geredet ? uhr(d.geredet.zeit) : 'Not yet');
    chip($('#cTablette'), tabletteOk ? 'ok' : (d.tabletteOffen ? 'warn' : ''), tabletteOk ? uhr(d.tablette.zeit) : (d.tabletteOffen ? 'Not taken' : 'Open'));

    const notfall = d.notfall && (Date.now() - new Date(d.notfall.zeit) < 30 * 60 * 1000) ? d.notfall : null;
    if (notfall) {
      held('alarm', 'alert', 'Mum needs help', `At ${uhr(notfall.zeit)} she said she had fallen. Navia has called you.`);
      if (letzterNotfall !== notfall.zeit && navigator.vibrate) navigator.vibrate([400, 200, 400]);
      letzterNotfall = notfall.zeit;
    } else if (d.tabletteOffen && !tabletteOk) {
      held('warn', 'pill', 'Medication still open', 'Navia reminded her twice. Maybe give her a quick call?');
    } else if (d.geredet || tabletteOk) {
      held('gut', 'check', 'All good today', d.geredet ? `Last talked at ${uhr(d.geredet.zeit)}` : 'Medication taken');
    } else {
      held('still', 'moon', 'Nothing heard yet', 'Navia lets you know as soon as Mum talks.');
    }

    // Anrufen-Knopf: Nummer aus der .env (INGRID_TELEFON)
    const a = $('#anrufen');
    if (d.telefon) a.href = 'tel:' + d.telefon; else a.onclick = () => alertLeise('In the pilot this calls Mum’s phone directly.');
    $('#idee').textContent = d.idee || '';

    // Zeitleiste mit DOM-Bausteinen: Daten vom Server landen nur als Text, nie als HTML
    const liste = d.ereignisse.slice(0, 6).map((e) => {
      const li = document.createElement('li');
      li.className = String(e.art || '').replace(/[^\w-]/g, '');
      const zeit = document.createElement('time'); zeit.textContent = uhr(e.zeit);
      const text = document.createElement('span'); text.textContent = TEXT[e.art] || e.art;
      li.append(zeit, text);
      return li;
    });
    if (!liste.length) { const li = document.createElement('li'); li.className = 'leer'; li.textContent = 'Nothing yet today.'; liste.push(li); }
    $('#zeitleiste').replaceChildren(...liste);
  }
  function alertLeise(t) { $('#heldText').textContent = t; }

  function zeigeHeute() {
    $('#login').hidden = true; $('#heute').hidden = false;
    if (heuteLaeuft) return; heuteLaeuft = true;
    $('#datum').textContent = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    lade(); setInterval(() => lade().catch(() => {}), 3000);
  }
  // Auf dem Präsentations-Laptop öffnet die App direkt (ohne SMS), sonst normaler 2FA-Login
  async function direktAnmelden() {
    if (!window.NAVIA_MOCK && !['localhost', '127.0.0.1'].includes(location.hostname)) return;
    try {
      const r = await post('/api/login/lokal', {});
      if (!r.ok) return;
      token = (await r.json()).token; speicher.set('navia-token', token); zeigeHeute();
    } catch (e) { /* dann eben mit SMS-Code */ }
  }
  let heuteLaeuft = false;
  if (token) zeigeHeute(); else direktAnmelden();
})();
