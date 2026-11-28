// Demo-Seite: Gerät und Familien-App nebeneinander, plus Knöpfe für die Vorführung.

(function () {
  const $ = (id) => document.getElementById(id);
  const geraet = $('geraet');

  const post = (url, daten) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten || {}) }).then((a) => a.json());

  // Satz an das Gerät schicken, als hätte Ingrid ihn gesagt
  function sagen(text) {
    if (!text.trim()) return;
    geraet.contentWindow.postMessage({ typ: 'ton-erlaubt' }, location.origin);
    geraet.contentWindow.postMessage({ typ: 'satz', text }, location.origin);
    $('label').textContent = '…';
    $('quelle').textContent = '';
  }

  $('satzForm').addEventListener('submit', (e) => {
    e.preventDefault();
    sagen($('satz').value);
    $('satz').value = '';
  });

  $('vorschlaege').addEventListener('click', (e) => {
    if (e.target.tagName === 'BUTTON') sagen(e.target.textContent);
  });

  // WLAN an/aus (simuliert)
  $('wlan').addEventListener('click', async () => {
    const an = $('wlan').getAttribute('aria-pressed') !== 'true';
    const daten = await post('/api/demo/offline', { an });
    setzeWlan(daten.offline);
  });

  function setzeWlan(offline) {
    $('wlan').setAttribute('aria-pressed', String(offline));
    $('wlan').textContent = offline ? 'WLAN wieder an' : 'WLAN aus';
    document.body.classList.toggle('ist-offline', offline);
  }

  $('erinnern').addEventListener('click', () => {
    geraet.contentWindow.postMessage({ typ: 'ton-erlaubt' }, location.origin);
    post('/api/demo/erinnerung');
  });
  $('spulen').addEventListener('click', () => post('/api/demo/vorspulen'));
  $('neu').addEventListener('click', async () => {
    await post('/api/demo/neu');
    $('label').textContent = '–';
    $('quelle').textContent = '';
  });

  // Was hat das Gerät erkannt? (kommt vom iframe)
  const NAMEN = {
    NOTFALL: 'Notfall',
    MEDIKAMENT_GENOMMEN: 'Tablette genommen',
    MEDIKAMENT_OFFEN: 'Tablette offen',
    PLAUDERN: 'Plaudern',
  };
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.typ !== 'erkannt') return;
    $('label').textContent = NAMEN[e.data.absicht] || e.data.absicht;
    $('erkannt').dataset.label = e.data.absicht;
  });

  // Live: wie schnell war das lokale Modell?
  const quelle = new EventSource('/api/demo/live');
  quelle.addEventListener('absicht', (e) => {
    const d = JSON.parse(e.data);
    $('quelle').textContent = `${d.quelle}, ${d.ms} ms`;
  });
  quelle.addEventListener('status', (e) => setzeWlan(JSON.parse(e.data).offline));

  // Welche Dienste sind eingerichtet?
  fetch('/api/status').then((a) => a.json()).then((s) => {
    const zeilen = [
      ['Gemini', s.dienste.gemini], ['Gradium', s.dienste.gradium], ['Tavily', s.dienste.tavily],
      ['Vonage', s.dienste.vonage], ['distil labs Modell', s.ollama.modellDa],
    ];
    $('dienste').replaceChildren(...zeilen.map(([name, ok]) => {
      const li = document.createElement('li');
      li.dataset.ok = ok ? 'ja' : 'nein';
      li.textContent = name;
      return li;
    }));
  });
})();
