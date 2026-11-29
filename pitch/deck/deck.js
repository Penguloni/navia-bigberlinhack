/* Navia Pitch: Steuerung. Ohne Bibliotheken, läuft offline. */
(function () {
  'use strict';
  // Adresse der Live-Demo: nur http(s) auf diesem Rechner erlaubt, sonst der Standard (kein javascript: o. Ä. über die URL)
  var DEMO = (function () {
    var wunsch = new URLSearchParams(location.search).get('demo');
    try {
      var u = new URL(wunsch || '');
      // Nur Navia auf diesem Rechner (Port 3333): nur dieser Seite gibt das Deck das Mikrofon weiter
      if (/^https?:$/.test(u.protocol) && /^(localhost|127\.0\.0\.1)$/.test(u.hostname) && u.port === '3333') return u.origin;
    } catch (e) { /* keine gültige Adresse */ }
    return 'http://localhost:3333';
  })();
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var buehne = $('#buehne');
  var folien = $$('.folie');
  var aktuell = -1;
  var sprache = 'en'; // seit 26.11.2026: Englisch zuerst (Jury aus ganz Europa), Taste L wechselt
  // Kein gespeicherter Wert mehr: Das Deck startet immer auf Englisch (nur ?lang=de schaltet beim Start um)
  var langParam = new URLSearchParams(location.search).get('lang');
  if (langParam) sprache = langParam;
  if (!window.TEXTE[sprache]) sprache = 'de';

  /* ---------- Skalierung auf jede Fenstergröße ---------- */
  function skaliere() {
    var s = Math.min(innerWidth / 1920, innerHeight / 1080);
    buehne.style.transform = 'translate(-50%, -50%) scale(' + s + ')';
    buehne.style.transformOrigin = 'center center';
  }
  addEventListener('resize', skaliere);

  /* ---------- Sicher einsetzen statt innerHTML ----------
     Unsere Texte enthalten kleine Auszeichnungen (<b>, <br>, <small>). Wir lesen sie mit DOMParser (dabei läuft nichts),
     entfernen Skripte und Ereignis-Attribute und setzen dann die fertigen Knoten ein. */
  function knoten(markup) {
    var doc = new DOMParser().parseFromString('<body>' + String(markup == null ? '' : markup) + '</body>', 'text/html');
    doc.querySelectorAll('script, iframe, object, embed, style, link, meta').forEach(function (e) { e.remove(); });
    doc.querySelectorAll('*').forEach(function (e) {
      Array.prototype.slice.call(e.attributes).forEach(function (a) {
        if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) e.removeAttribute(a.name);
      });
    });
    var teil = document.createDocumentFragment();
    Array.prototype.slice.call(doc.body.childNodes).forEach(function (n) { teil.appendChild(document.importNode(n, true)); });
    return teil;
  }
  function setze(el, markup) { el.replaceChildren(knoten(markup)); }
  function haengeAn(el, markup) { el.appendChild(knoten(markup)); }

  /* ---------- Texte ---------- */
  function t(key) { var d = window.TEXTE[sprache]; return (d && d[key] != null) ? d[key] : (window.TEXTE.de[key] || ''); }
  function setzeTexte() {
    document.documentElement.lang = sprache;
    $$('[data-t]').forEach(function (el) { setze(el, t(el.getAttribute('data-t'))); });
    zeigeZahlen(false);
    setzeGruss();
    if (geraete && geraete[farbIdx]) farbname.textContent = geraetName(geraete[farbIdx]);
    setzeNameFarbNamen();
    baueFunds();
    setzeMessung();
    bauePartner();
    if (folien[aktuell] && folien[aktuell].dataset.name === 'offline') zeigeBeispiel(false);
  }

  /* ---------- Einblende-Reihenfolge ---------- */
  folien.forEach(function (f) { $$('.a', f).forEach(function (el, i) { el.style.setProperty('--i', i); }); });

  /* ---------- Zahlen hochzählen ---------- */
  function format(z, wert) {
    var loc = sprache === 'de' ? 'de-DE' : 'en-US';
    return wert.toLocaleString(loc, { minimumFractionDigits: z.stellen, maximumFractionDigits: z.stellen });
  }
  var zaehlLaeufe = [];
  function zeigeZahlen(animiert, folie) {
    zaehlLaeufe.forEach(cancelAnimationFrame); zaehlLaeufe = [];
    $$('.zaehler', folie).forEach(function (el, idx) {
      var z = window.ZAHLEN[el.getAttribute('data-z')]; if (!z) return;
      if (!animiert || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = format(z, z.wert); return; }
      el.textContent = format(z, 0);
      var dauer = 1100, start = null, verz = 450 + idx * 200;
      function schritt(ts) {
        if (start === null) start = ts + verz;
        var p = Math.max(0, Math.min(1, (ts - start) / dauer));
        var e = 1 - Math.pow(1 - p, 3);
        el.textContent = format(z, z.wert * e);
        if (p < 1) zaehlLaeufe.push(requestAnimationFrame(schritt));
      }
      zaehlLaeufe.push(requestAnimationFrame(schritt));
    });
  }

  /* ---------- Navigation ---------- */
  var leiste = $('#leiste');
  folien.forEach(function (f, i) {
    var b = document.createElement('button');
    b.setAttribute('aria-label', 'Folie ' + (i + 1));
    if (f.classList.contains('anhang')) b.className = 'anhang';
    b.addEventListener('click', function () { geheZu(i); });
    leiste.appendChild(b);
  });

  function geheZu(n) {
    n = Math.max(0, Math.min(folien.length - 1, n));
    if (n === aktuell) return;
    var alt = folien[aktuell];
    if (alt) { alt.classList.remove('aktiv'); verlasse(alt); }
    aktuell = n;
    var neu = folien[n];
    neu.classList.add('aktiv');
    $$('button', leiste).forEach(function (b, i) { b.classList.toggle('aktiv', i === n); });
    document.body.classList.toggle('ist-video', neu.dataset.name === 'start');
    betrete(neu);
    try { history.replaceState(null, '', '#' + (n + 1)); } catch (e) {}
  }
  function weiter() {
    if (folien[aktuell].dataset.name === 'start' && !videoGestartet) { starteVideo(); return; }
    // Nach "Danke" nicht aus Versehen in den Anhang klicken: dafür Taste A
    // 29.11. (Lean): Schluss ist bei "Danke". Der Anhang (Pilot, Markt, Zahlen) nur mit Taste A, für Fragen der Jury.
    if (folien[aktuell].dataset.name === 'danke') return;
    geheZu(aktuell + 1);
  }
  var anhangStart = folien.findIndex(function (f) { return f.classList.contains('anhang'); });

  /* ---------- Use of Funds (Ask und Anhang) ---------- */
  function baueFunds() {
    var fb = $('#fundsBalken'), ul = $('#uofListe');
    var funds = window.FUNDS || [];
    if (fb) {
      fb.replaceChildren();
      funds.forEach(function (f, i) {
        var d = document.createElement('div');
        d.style.flex = f.prozent + ' 0 0';
        d.style.transitionDelay = (0.9 + i * 0.25) + 's';
        d.textContent = t(f.key) + ' [' + f.prozent + ' %]';
        fb.appendChild(d);
      });
    }
    if (ul) {
      ul.replaceChildren();
      funds.forEach(function (f, i) {
        var z = document.createElement('div');
        z.className = 'uof-zeile a';
        z.style.setProperty('--i', i + 3);
        setze(z, '<b>' + t(f.key) + '<small>' + t('uof.d' + (i + 1)) + '</small></b>' +
          '<span class="bahn"><i style="--p:' + f.prozent + ';transition-delay:' + (0.8 + i * 0.2) + 's"></i></span>' +
          '<span class="pz platzhalter">' + f.prozent + ' %</span>');
        ul.appendChild(z);
      });
    }
  }
  function zurueck() { geheZu(aktuell - 1); }

  function betrete(f) {
    var name = f.dataset.name;
    zeigeZahlen(true, f); // Zahlen zählen beim Betreten hoch
    if (name === 'start') setzeVideoZurueck();
    if (name === 'demo') starteDemo();
    if (name === 'offline') starteOffline();
  }
  function verlasse(f) {
    var name = f.dataset.name;
    if (name === 'start') { intro.pause(); }
    if (name === 'demo') stoppeDemo();
    if (name === 'offline') stoppeOffline();
  }

  /* ---------- 1 Intro-Video ---------- */
  var intro = $('#intro');
  var overlay = $('#startOverlay');
  var videoGestartet = false;
  var videoFehlt = false;
  var quellen = intro.querySelectorAll('source');
  quellen[quellen.length - 1].addEventListener('error', function () { videoFehlt = true; });
  intro.addEventListener('error', function () { videoFehlt = true; });
  function setzeVideoZurueck() {
    videoGestartet = false;
    overlay.classList.remove('weg');
    try { intro.currentTime = 0; } catch (e) {}
  }
  function starteVideo() {
    if (videoFehlt) { toast('Video fehlt: video/navia-intro.mp4'); geheZu(1); return; }
    videoGestartet = true;
    intro.muted = false; intro.volume = 1;
    var p = intro.play();
    overlay.classList.add('weg');
    if (p && p.catch) p.catch(function () {
      intro.muted = true; intro.play().catch(function () { toast('Video konnte nicht starten'); geheZu(1); });
      toast('Ton vom Browser blockiert: noch einmal klicken');
    });
  }
  intro.addEventListener('ended', function () { if (folien[aktuell].dataset.name === 'start') setTimeout(function () { geheZu(1); }, 600); });
  $('#startKnopf').addEventListener('click', function (e) { e.stopPropagation(); starteVideo(); });
  overlay.addEventListener('click', starteVideo);
  intro.addEventListener('click', function () { if (intro.muted) { intro.muted = false; return; } intro.paused ? intro.play() : intro.pause(); });

  /* ---------- 3 Farben und Wand ---------- */
  // Gerätefarben kommen aus geraete.js oder, wenn vorhanden, aus ../renders/saeule/farben.json
  var CFG = window.GERAETE || { liste: [] };
  var ordnerParam = new URLSearchParams(location.search).get('saeule');
  if (ordnerParam) CFG.ordner = ordnerParam; // nur zum Testen: ?saeule=ordner/
  var geraete = CFG.liste.slice();
  var farbIdx = 0;
  var geraetBild = $('#geraetBild'), kreis = $('#geraetKreis'), farbname = $('#farbname'), gb = $('#geraetBuehne');

  function geraetName(g) { return (g && (g[sprache] || g.de || g.id)) || ''; }
  function kreisFarbe(hex) { return 'color-mix(in srgb, ' + hex + ' 30%, var(--grund))'; }
  function slug(s) { return String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function ausJson(data) {
    var roh = Array.isArray(data) ? data : (data && (data.farben || data.colors || data.colorways || data.liste));
    if (!roh && data && typeof data === 'object') roh = Object.keys(data).map(function (k) { var v = data[k]; return typeof v === 'string' ? { name: k, hex: v } : Object.assign({ name: k }, v); });
    if (!Array.isArray(roh)) return [];
    return roh.map(function (e) {
      if (typeof e === 'string') e = { name: e };
      var datei = e.bild || e.datei || e.file || e.render || '';
      var name = e.de || e.name_de || e.name || e.label || e.id || '';
      var id = e.id || e.slug || (datei ? String(datei).replace(/^.*[\\/]/, '').replace(/-front\.png$/i, '').replace(/\.png$/i, '') : slug(name));
      return {
        id: id, de: name || id,
        en: e.en || e.name_en || ((CFG.saeule || []).filter(function (x) { return x.id === id; })[0] || {}).en || name || id,
        hex: e.hex || e.hex_koerper || e.hex_body || e.farbe || e.color || e.colour || '#CCCCCC',
        bild: /\.(png|webp|jpe?g)$/i.test(datei) ? (/^(https?:|\.|\/)/.test(datei) ? datei : CFG.ordner + String(datei).replace(/^.*[\\/]/, '')) : CFG.ordner + id + '-front.png'
      };
    });
  }
  function bildLaedt(src) {
    return new Promise(function (ok) { var i = new Image(); var to = setTimeout(function () { ok(false); }, 4000); i.onload = function () { clearTimeout(to); ok(true); }; i.onerror = function () { clearTimeout(to); ok(false); }; i.src = src; });
  }
  // Übernimmt eine Säulen-Liste, aber nur die Einträge, deren Bild wirklich lädt
  function nimmSaeulen(liste, woher) {
    return Promise.all(liste.map(function (g) { return bildLaedt(g.bild); })).then(function (oks) {
      var gut = liste.filter(function (g, i) { return oks[i]; });
      if (!gut.length) return false;
      geraete = gut;
      document.body.classList.add('saeule');
      if (CFG.zuschnitt) document.documentElement.style.setProperty('--zuschnitt', CFG.zuschnitt);
      if (!CFG.wandSaeule) $('#wandKnopf').style.display = 'none'; else $('#wandBild').src = CFG.wandSaeule;
      baueGeraete(); console.info('Navia: ' + gut.length + ' Säulen-Renders (' + woher + ')');
      return true;
    });
  }
  function ladeSaeulen() {
    // 1. Säulen-Liste aus geraete.js (geht auch per Doppelklick ohne Server)
    var start = (CFG.saeule && CFG.saeule.length) ? nimmSaeulen(CFG.saeule, 'geraete.js') : Promise.resolve(false);
    // 2. Mit Server zusätzlich farben.json lesen: neue Farben erscheinen ohne Code-Änderung
    if (!CFG.ordner || !window.fetch || location.protocol === 'file:') return start;
    return start.then(function () {
      return fetch(CFG.ordner + 'farben.json', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (data) { var liste = ausJson(data); if (liste.length) return nimmSaeulen(liste, 'farben.json'); })
        .catch(function () { /* kein farben.json: Liste aus geraete.js bleibt */ });
    });
  }
  function zeigeFarbe(i, sanft) {
    var g = geraete[i]; if (!g) return;
    farbIdx = i;
    $$('#farbpunkte .fp').forEach(function (b, j) { b.classList.toggle('aktiv', j === i); });
    gb.classList.remove('wand'); var wk = $('#wandKnopf'); wk.classList.remove('aktiv'); wk.setAttribute('data-t', 'loesung.wand'); setze(wk, t('loesung.wand'));
    kreis.style.backgroundColor = kreisFarbe(g.hex);
    farbname.textContent = geraetName(g);
    if (!sanft) { geraetBild.src = g.bild; return; }
    geraetBild.classList.add('wechsel');
    setTimeout(function () { geraetBild.onload = function () { geraetBild.classList.remove('wechsel'); }; geraetBild.src = g.bild; }, 260);
  }
  function baueGeraete() {
    var fp = $('#farbpunkte'); fp.replaceChildren();
    geraete.forEach(function (g, i) {
      var b = document.createElement('button');
      b.className = 'fp'; b.style.setProperty('--fp', g.hex); b.setAttribute('aria-label', geraetName(g));
      b.addEventListener('click', function () { zeigeFarbe(i, true); });
      fp.appendChild(b);
      var pre = new Image(); pre.src = g.bild;
    });
    zeigeFarbe(Math.min(farbIdx, geraete.length - 1), false);
    var reihe = $('#schlussReihe'); reihe.replaceChildren();
    geraete.forEach(function (g) { var im = document.createElement('img'); im.src = g.bild; im.alt = ''; reihe.appendChild(im); });
    baueNameFarben();
    setzeNameGeraet();
  }
  if (CFG.wand) { $('#wandBild').src = CFG.wand; } else { $('#wandKnopf').style.display = 'none'; }
  $('#wandKnopf').addEventListener('click', function () {
    var an = gb.classList.toggle('wand');
    this.classList.toggle('aktiv', an);
    this.setAttribute('data-t', an ? 'loesung.tisch' : 'loesung.wand');
    setze(this, t(an ? 'loesung.tisch' : 'loesung.wand'));
  });

  /* ---------- 10 Personalisierung: Name, Stimme, Farben ---------- */
  // Klick auf das Gerät: anderer Beispielname. Klick auf eine Farbe: Gerät in dieser Farbe (Farben aus geraete.js).
  var namen = ['Lotte', 'Navia', 'Frieda', 'Anni'];
  var nameIdx = 0, nameFarbe = 1;
  function setzeGruss() { var sb = $('#sprechblase'); if (sb) sb.textContent = t('name.gruss').replace('{name}', namen[nameIdx]); }
  function setzeNameGeraet() {
    if (!geraete.length) return;
    var i = nameFarbe % geraete.length, g = geraete[i];
    if (g && $('#nameGeraet')) $('#nameGeraet').src = g.bild;
    $$('#nameFarben .nf').forEach(function (b, j) { b.classList.toggle('aktiv', j === i); });
  }
  function baueNameFarben() {
    var box = $('#nameFarben'); if (!box) return;
    box.replaceChildren();
    geraete.forEach(function (g, i) {
      var b = document.createElement('button');
      b.className = 'nf'; b.style.setProperty('--fp', g.hex); b.setAttribute('aria-label', geraetName(g));
      // Schatten am Rahmen statt am Bild: sonst schneidet die Bildmaske den Schatten als Rechteck ab
      var rahmen = document.createElement('i'); rahmen.className = 'nf-bild';
      var im = document.createElement('img'); im.src = g.bild; im.alt = '';
      var sp = document.createElement('span'); sp.textContent = geraetName(g);
      rahmen.appendChild(im); b.appendChild(rahmen); b.appendChild(sp);
      b.addEventListener('click', function () {
        if (nameFarbe === i) return;
        nameFarbe = i;
        var bild = $('#nameGeraet'); bild.classList.add('wechsel');
        setTimeout(function () { bild.onload = function () { bild.classList.remove('wechsel'); }; setzeNameGeraet(); }, 220);
      });
      box.appendChild(b);
    });
  }
  function setzeNameFarbNamen() { $$('#nameFarben .nf span').forEach(function (s, j) { if (geraete[j]) s.textContent = geraetName(geraete[j]); }); }
  // Im Artefakt fehlt der Anhang, dann gibt es diese Bühne nicht
  if ($('#nameBuehne')) $('#nameBuehne').addEventListener('click', function () {
    nameIdx = (nameIdx + 1) % namen.length;
    var schild = $('#namensschild'), blase = $('#sprechblase');
    schild.classList.add('wechsel'); blase.classList.add('wechsel');
    setTimeout(function () {
      schild.textContent = namen[nameIdx];
      setzeGruss();
      schild.classList.remove('wechsel'); blase.classList.remove('wechsel');
    }, 300);
  });

  /* ---------- 5 Live-Demo (26.11.2026 nachmittags): die ganze Folie zeigt DEMO/demo ---------- */
  var demoFolie = $('.folie-demo');
  var frameDemo = $('#frameDemo');
  var demoLive = false, demoTimer = null;
  var LIVE_DEMO = true;
  function demoErreichbar() {
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 1800);
    return fetch(DEMO + '/api/info?t=' + Date.now(), { mode: 'no-cors', cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
      .then(function () { clearTimeout(timer); return true; })
      .catch(function () { clearTimeout(timer); return false; });
  }
  // App erreichbar: Demo laden. Sonst nur der Hinweis, wie man sie startet.
  // v11: Läuft die App nicht (oder im Artefakt), zeigt die Folie die Demo im Browser (livedemo/, mit Claude).
  var demoEingebettet = false;
  function pruefeDemo() {
    demoErreichbar().then(function (ok) {
      if (folien[aktuell] !== demoFolie) return;
      if (ok && !demoLive) { frameDemo.setAttribute('allow', 'microphone ' + DEMO + '; autoplay ' + DEMO + '; fullscreen'); frameDemo.setAttribute('src', DEMO + '/demo/?thema=creme'); demoEingebettet = false; }
      // Auf dem Laptop nie die alte eingebaute Demo zeigen (kam kurz hoch, wenn die App gerade neu startete): weiter prüfen
      if (!ok && !demoEingebettet && IM_ARTEFAKT) {
        frameDemo.setAttribute('src', 'livedemo/index.html'); demoEingebettet = true;
        // Auf dem Laptop ohne App: Spracherkennung des Browsers hört gleich mit
        if (!IM_ARTEFAKT && window.NaviaEngine) window.NaviaEngine.hoerenStarten();
      }
      demoLive = ok;
      if (ok || demoEingebettet) demoFolie.classList.add('ist-live');
    });
  }
  // Im Artefakt (kein Laptop-Server möglich): Navia hört sofort zu, ohne Klick.
  // Muss direkt im Tasten- oder Klick-Ereignis passieren, darum hier und nicht nach dem Prüfen.
  var IM_ARTEFAKT = location.protocol === 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  function starteDemo() {
    if (IM_ARTEFAKT && window.NaviaEngine) window.NaviaEngine.hoerenStarten();
    if (!LIVE_DEMO) return;
    pruefeDemo();
    clearInterval(demoTimer);
    demoTimer = setInterval(function () { if (!demoLive) pruefeDemo(); }, 3000);
  }
  function stoppeDemo() {
    clearInterval(demoTimer);
    // Demo entladen, damit Navia auf anderen Folien nicht plötzlich spricht
    frameDemo.setAttribute('src', 'about:blank');
    if (window.NaviaEngine) { window.NaviaEngine.hoerenStoppen(); window.NaviaEngine.zuruecksetzen(); }
    demoLive = false; demoEingebettet = false; demoFolie.classList.remove('ist-live');
    gibFokusZurueck();
  }
  function gibFokusZurueck() {
    if (document.activeElement && document.activeElement.tagName === 'IFRAME') document.activeElement.blur();
    window.focus();
  }
  // Klicker und Pfeiltasten aus der Demo: Gerät und App schicken eine Nachricht an das Deck (window.top)
  addEventListener('message', function (e) {
    var d = e.data || {};
    if (d.navia === 'weiter') { gibFokusZurueck(); weiter(); }
    if (d.navia === 'zurueck') { gibFokusZurueck(); zurueck(); }
  });
  // Hinweis, solange Tasten an die Demo gehen
  addEventListener('blur', function () { setTimeout(function () {
    var inDemo = document.activeElement && document.activeElement.tagName === 'IFRAME';
    document.body.classList.toggle('fokus-demo', !!inDemo);
  }, 0); });
  addEventListener('focus', function () { document.body.classList.remove('fokus-demo'); });


  /* ---------- NEU 26.11.2026: Offline-Folie, Messwerte, Partner ---------- */
  var offTimer = null, offIdx = 0;
  function zeigeBeispiel(sanft) {
    var liste = window.OFFLINE_BSP || []; if (!liste.length) return;
    var b = liste[offIdx % liste.length], band = $('#oBand'); if (!band) return;
    function setze() {
      setze($('#oZitat'), (sprache === 'de' && b.zitat_de) ? b.zitat_de : b.zitat);
      $('#oGlosse').textContent = sprache === 'de' ? b.de : b.en;
      var et = $('#oEtikett'); et.className = 'o-etikett ' + (b.klasse || ''); et.textContent = t(b.etikett);
      band.classList.remove('wechsel');
    }
    if (!sanft) { setze(); return; }
    band.classList.add('wechsel'); setTimeout(setze, 380);
  }
  function starteOffline() { offIdx = 0; zeigeBeispiel(false); clearInterval(offTimer); offTimer = setInterval(function () { offIdx++; zeigeBeispiel(true); }, 2800); }
  function stoppeOffline() { clearInterval(offTimer); }
  function setzeMessung() {
    var m = window.MESSUNG || {}, alle = true;
    $$('.o-balken').forEach(function (el) {
      var w = m[el.getAttribute('data-eval')], wert = $('.o-wert', el);
      if (w == null) { alle = false; el.classList.add('leer'); el.style.removeProperty('--p'); $('.o-bahn i', el).style.setProperty('--p', 100); wert.textContent = t('off.leer'); }
      else { el.classList.remove('leer'); $('.o-bahn i', el).style.setProperty('--p', w); wert.textContent = format({ stellen: 0 }, w) + ' %'; }
    });
    $$('[data-eval-fakt]').forEach(function (el) {
      var k = el.getAttribute('data-eval-fakt'), w = m[k];
      if (w == null) { alle = false; el.classList.add('leer'); el.textContent = t('off.leer'); return; }
      el.classList.remove('leer');
      el.textContent = k === 'eval.ms' ? format({ stellen: 0 }, w) + ' ms' : (typeof w === 'number' ? format({ stellen: 0 }, w) : w);
    });
    var f = $('.folie[data-name=offline]'); if (f) f.classList.toggle('gemessen', alle);
  }
  function bauePartner() {
    var box = $('#partnerRaster'); if (!box) return;
    box.replaceChildren();
    (window.PARTNER || []).forEach(function (p, i) {
      var d = document.createElement('div'); d.className = 'p-karte a'; d.style.setProperty('--i', i + 2);
      var txt = p[sprache] || p.de;
      setze(d, '<div class="p-logo"><b>' + p.name + '</b></div><span class="p-rolle">' + txt[0] + '</span><p>' + txt[1] + '</p><code>' + p.code + '</code>');
      // Offizielles Logo, falls abgelegt: erst SVG, dann PNG
      var logo = new Image(), ziel = $('.p-logo', d);
      logo.alt = p.name;
      logo.onload = function () { ziel.replaceChildren(); ziel.appendChild(logo); if (p.zeichen) { ziel.classList.add('zeichen'); haengeAn(ziel, '<b>' + p.name + '</b>'); } };
      logo.onerror = function () { if (!/\.png$/.test(logo.src)) logo.src = 'assets/partner/' + p.id + '.png'; };
      logo.src = (window.PARTNER_LOGOS && window.PARTNER_LOGOS[p.id]) || ('assets/partner/' + p.id + '.svg');
      box.appendChild(d);
    });
    var s = document.createElement('div'); s.className = 'p-karte summe a'; s.style.setProperty('--i', 9);
    setze(s, '<b>' + t('partner.summe') + '</b><p>' + t('partner.summe.d') + '</p>');
    box.appendChild(s);
  }

  /* ---------- Tasten ---------- */
  function vollbild() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(function () {});
    else document.exitFullscreen();
  }
  document.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var k = e.key;
    var schwarz = $('#schwarz');
    if (schwarz.classList.contains('an') && k !== 'F11') { schwarz.classList.remove('an'); e.preventDefault(); return; }
    switch (k) {
      case 'ArrowRight': case 'ArrowDown': case 'PageDown': case ' ': case 'Enter': case 'n': case 'N':
        e.preventDefault(); weiter(); break;
      case 'ArrowLeft': case 'ArrowUp': case 'PageUp': case 'Backspace': case 'p': case 'P':
        e.preventDefault(); zurueck(); break;
      case 'Home': geheZu(0); break;
      case 'End': geheZu(folien.length - 1); break;
      case 'f': case 'F': vollbild(); break;
      case 'l': case 'L':
        sprache = sprache === 'de' ? 'en' : 'de';
        try { localStorage.setItem('navia-sprache', sprache); } catch (er) {}
        setzeTexte(); toast(sprache === 'de' ? 'Deutsch' : 'English'); break;
      case 'b': case 'B': case '.': schwarz.classList.add('an'); break;
      case 'r': case 'R': if (folien[aktuell] === demoFolie) { frameDemo.setAttribute('src', 'about:blank'); demoLive = false; pruefeDemo(); toast('Demo neu geladen'); } break;
      case 'o': case 'O': window.open(DEMO + '/demo', 'navia-demo'); break;
      case 'a': case 'A': if (anhangStart > 0) geheZu(aktuell >= anhangStart ? folien.findIndex(function (f) { return f.dataset.name === 'danke'; }) : anhangStart); break;
      case '0': geheZu(9); break;
      default:
        if (/^[1-9]$/.test(k)) geheZu(parseInt(k, 10) - 1);
    }
  });
  // Wenn das Video läuft, Mausklick irgendwo = nichts weiter (Klicker nutzt Tasten).

  /* ---------- Hinweis ---------- */
  var toastTimer;
  function toast(text) { var el = $('#toast'); el.textContent = text; el.classList.add('an'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.remove('an'); }, 1800); }

  /* ---------- Mauszeiger ausblenden ---------- */
  var mausTimer;
  addEventListener('mousemove', function () { document.body.classList.remove('kein-cursor'); clearTimeout(mausTimer); mausTimer = setTimeout(function () { document.body.classList.add('kein-cursor'); }, 2500); });

  /* ---------- Wischen auf Handy und Tablet (v8, für das geteilte Artifact) ---------- */
  var wischX = null, wischY = null;
  addEventListener('touchstart', function (e) { var p = e.changedTouches[0]; wischX = p.clientX; wischY = p.clientY; }, { passive: true });
  addEventListener('touchend', function (e) {
    if (wischX == null) return;
    var p = e.changedTouches[0], dx = p.clientX - wischX, dy = p.clientY - wischY; wischX = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0) weiter(); else zurueck();
  }, { passive: true });

  /* ---------- Start ---------- */
  baueGeraete();
  ladeSaeulen();
  setzeTexte();
  skaliere();
  addEventListener('hashchange', function () { var n = parseInt((location.hash || '').slice(1), 10); if (!isNaN(n)) geheZu(n - 1); });
  var start = parseInt((location.hash || '').slice(1), 10);
  geheZu(isNaN(start) ? 0 : start - 1);
})();
