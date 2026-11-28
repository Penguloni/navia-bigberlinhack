// ============================================================
// Verbindet Gerät und Familien-App mit der Navia-Engine im Browser (27.11.2026).
// Alle Anfragen an /api/... gehen statt an den Server an NaviaEngine.
// Gesucht wird die oberste Seite derselben Herkunft, damit Gerät und App
// denselben Zustand teilen (im Deck ist das die Deck-Seite selbst).
// ============================================================
(function () {
  'use strict';

  function findeEngine() {
    var w = window, beste = null;
    for (var i = 0; i < 6; i++) {
      try { if (w.NaviaEngine) beste = w.NaviaEngine; } catch (e) { break; }
      if (w.parent === w) break;
      try { void w.parent.location.href; } catch (e) { break; }   // fremde Herkunft: hier aufhören
      w = w.parent;
    }
    return beste;
  }
  var engine = findeEngine();
  if (!engine) return;
  window.NAVIA_MOCK = true;
  window.NAVIA_HOEREN = {
    starten: function () { return engine.hoerenStarten(); },
    laeuft: function () { return engine.hoertZu(); },
    fertig: function () { engine.fertigGesprochen(); },
    aufSatz: function (f) { engine.verbinden('satz', f); },
    aufTeil: function (f) { engine.verbinden('teil', f); },
    aufAktiv: function (f) { engine.verbinden('aktiv', f); }
  };
  document.documentElement.classList.add('vorschau');

  // Eine sehr kurze, stille WAV-Datei: Das Gerät "spielt" sie ab, während die Claude-Stimme schon gesprochen hat
  function stilleWav() {
    var n = 800, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    function s(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
    s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    s(36, 'data'); v.setUint32(40, n * 2, true);
    return new Blob([buf], { type: 'audio/wav' });
  }

  var echt = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (url, opts) {
    var pfad = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    if (pfad.indexOf('/api/') !== 0) return echt(url, opts);
    opts = opts || {};
    var body = {};
    try { if (typeof opts.body === 'string') body = JSON.parse(opts.body); } catch (e) {}

    if (pfad === '/api/sprechen') {
      return engine.sprechen(body.text || '').then(function (gesprochen) {
        return gesprochen ? new Response(stilleWav(), { status: 200, headers: { 'Content-Type': 'audio/wav' } })
                          : new Response('', { status: 503 });
      });
    }
    if (pfad === '/api/hoeren') return Promise.resolve(new Response(JSON.stringify({ fehler: 'not available' }), { status: 503 }));
    return Promise.resolve(engine.anfrage(pfad, body)).then(function (d) {
      if (d === null) return new Response(JSON.stringify({ fehler: 'unknown' }), { status: 404 });
      return new Response(JSON.stringify(d), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
  };
})();
