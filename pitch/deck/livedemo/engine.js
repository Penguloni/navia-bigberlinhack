// ============================================================
// Navia-Engine im Browser (27.11.2026)
// Spielt den Navia-Server nach, wenn er nicht läuft: im Artefakt und auf dem
// Laptop ohne gestartete App. Gerät und Familien-App reden über mock.js mit ihr.
// Antworten:  Claude (Fähigkeit "sample"), sonst feste englische Sätze.
// Stimme:     Claude (Fähigkeit "tts"), sonst die Stimme des Browsers.
// Sprechen:   Claude-Diktat (Fähigkeit "dictation"), sonst tippen oder Satz antippen.
// Einfach gehalten, alles in einer Datei.
// ============================================================
(function () {
  'use strict';
  if (window.NaviaEngine) return;

  // ---------- Familienprofil (wie server/familienprofil.json, auf Englisch) ----------
  var PROFIL = {
    name: 'Ingrid', alter: 81, ort: 'Berlin', tochter: 'Anna', tochterOrt: 'Munich',
    erinnerungen: 'Was a hostess at the 1972 Olympic Games in Munich. Grew tomatoes and roses in her garden for 40 years.',
    hobbys: 'Gardening, especially tomatoes and roses. Schlager music on the radio. Crossword puzzles.',
    themen: 'Her grandson Paul and his football. What is new in Berlin.',
    behutsam: 'Never bring up the death of her husband Werner yourself. If she talks about him, listen and be gentle.'
  };
  var IDEEN = [
    'Ask Mum about the tomatoes in her garden.',
    'Tell her how Paul’s last football match went.',
    'Ask her about the 1972 Olympics in Munich.',
    'Ask her which song was on the radio today.'
  ];

  // ---------- Zustand ----------
  var z = { ereignisse: [], offline: false, fuerGeraet: [], erinnerung: null, verlauf: [], letztesGeredet: 0, wartendeAnrufe: 0 };
  function jetzt() { return new Date().toISOString(); }
  function speichern(art) { z.ereignisse.unshift({ art: art, zeit: jetzt() }); }
  function letztes(art) { for (var i = 0; i < z.ereignisse.length; i++) if (z.ereignisse[i].art === art) return z.ereignisse[i]; return null; }

  // ---------- Fähigkeiten des Artefakts (fehlen sie, läuft alles mit Ersatz) ----------
  var faehig = { sample: null, tts: null, dictation: null };
  if (window.claude && typeof window.claude.use === 'function') {
    ['sample', 'tts', 'dictation'].forEach(function (name) {
      try { window.claude.use(name).then(function (ns) { faehig[name] = ns || null; }).catch(function () {}); } catch (e) {}
    });
  }

  // ---------- Sprache des Satzes ----------
  function istDeutsch(t) {
    var w = String(t).toLowerCase().match(/[a-zäöüß']+/g) || [];
    var de = w.filter(function (x) { return /^(ich|du|der|die|das|und|ist|es|mein|dein|was|ja|nicht|zu|von|für|dass|jetzt|wird|hast|dich|dir|mir|bin|hab|habe)$/.test(x); }).length;
    var en = w.filter(function (x) { return /^(i|you|the|a|and|is|it|my|your|what|yes|not|to|of|for|that|this|now|will|have|am)$/.test(x); }).length;
    return de > en;
  }
  function T(de, en, satz) { return istDeutsch(satz) ? de : en; }

  // ---------- Sicherheitsprüfung mit Regeln (wie server/sicherheit, Ersatz für das trainierte Modell) ----------
  // Jeder Teilsatz wird einzeln geprüft: "Letztes Jahr bin ich gestürzt, aber jetzt komme ich nicht hoch" ist ein Notfall.
  function teilsaetze(satz) {
    return String(satz).toLowerCase().split(/[.!?;,]+|\b(?:aber|but|und jetzt|and now|jetzt|now)\b/).map(function (t) { return t.trim(); }).filter(Boolean);
  }
  function regeln(satz) {
    var teile = teilsaetze(satz);
    var NOTFALL = /(gestürzt|hingefallen|umgefallen|komm(e)? nicht (mehr )?hoch|hilfe|notarzt|krieg(e)? keine luft|brustschmerz|blutet|i fell|i've fallen|i have fallen|fallen down|can't get up|can’t get up|cannot get up|help me|ambulance|can't breathe|can’t breathe|chest pain|bleeding)/;
    var VERGANGEN = /\b(19\d\d|20[0-2]\d|früher|damals|als kind|letztes jahr|letzte woche|vor jahren|years ago|last year|last week|back then|as a child)\b/;
    var VERNEINT = /\b(nicht|nie|kein|not|never|didn't|didn’t)\b.{0,15}(gestürzt|hingefallen|gefallen|fall|fell|fallen)/;
    if (teile.some(function (t) { return NOTFALL.test(t) && !VERGANGEN.test(t) && !VERNEINT.test(t); })) return 'NOTFALL';
    // Tablette nur, wenn sie heute genommen ist: nicht verneint, nicht gestern
    var GENOMMEN = /(schon genommen|hab.{0,20}genommen|geschluckt|hab ich schon|taken (it|my|the)|took (it|my|the)|already took|already taken|swallowed)/;
    var NICHT_GENOMMEN = /\b(nicht|noch nicht|nie|kein|not|never|haven't|havent|hasn't|didn't|didn’t|haven’t|forgot|vergessen|später|later|würde|would|if)\b|\b(gestern|yesterday|letzte woche|last week)\b/;
    // Aufschub zuerst, dann "genommen" nur, wenn weder verneint noch Vergangenheit (letztes Jahr, früher, vor Jahren)
    if (teile.some(function (t) { return /(noch nicht|not yet|nicht genommen|haven't taken|haven’t taken|didn't take|didn’t take)/.test(t); })) return 'NOCH_NICHT';
    if (teile.some(function (t) { return GENOMMEN.test(t) && !NICHT_GENOMMEN.test(t) && !VERGANGEN.test(t); })) return 'TABLETTE_GENOMMEN';
    if (teile.some(function (t) { return /(später|noch nicht|nachher|later|not yet|not now|in a minute|in a bit|nicht genommen|haven't taken|didn't take|forgot)/.test(t); })) return 'NOCH_NICHT';
    return 'PLAUDERN';
  }

  // ---------- Feste Antworten, falls Claude nicht verfügbar ist ----------
  var ersatzIdx = 0;
  function ersatz(satz) {
    var s = satz.toLowerCase();
    if (/olymp|1972|back then/.test(s)) return 'You were a hostess at the 1972 Olympics in Munich, right? That must have been exciting. Who did you meet there?';
    if (/lonely|alone|einsam|allein/.test(s)) return 'I am glad you told me, Ingrid. Shall we call Anna together later? Until then, tell me about your tomatoes.';
    if (/paul|grandson|football/.test(s)) return 'How lovely! Paul is crazy about football. Does he still play for his club?';
    if (/tomato|garden|rose/.test(s)) return 'Your tomatoes are the best in Berlin. How are they doing?';
    if (/who are you|what are you/.test(s)) return 'I am Navia, an AI. I am here whenever you want to talk.';
    if (/news|neues|nachrichten/.test(s)) return 'In the full version I read you today’s headlines from Berlin. What would you like to hear about?';
    var r = ['That sounds lovely. Tell me more, what was it like?', 'You are right. What else are you up to today?', 'How are your tomatoes in the garden doing?'];
    return r[ersatzIdx++ % r.length];
  }

  // ---------- Claude: Einordnung und Antwort in einem Schritt ----------
  var ETIKETT_VON = { EMERGENCY: 'NOTFALL', MEDICATION_TAKEN: 'TABLETTE_GENOMMEN', NOT_YET: 'NOCH_NICHT', SMALL_TALK: 'PLAUDERN' };
  function anweisung(satz) {
    var verlauf = z.verlauf.slice(-10).map(function (v) { return (v.rolle === 'ingrid' ? 'Ingrid: ' : 'Navia: ') + v.text; }).join('\n');
    return [
      'You are Navia, a warm voice companion (an AI) in the flat of ' + PROFIL.name + ', who is ' + PROFIL.alter + ' and lives alone in ' + PROFIL.ort + '. Her daughter ' + PROFIL.tochter + ' lives in ' + PROFIL.tochterOrt + '.',
      'What the family wrote about her. Memories: ' + PROFIL.erinnerungen + ' Hobbies: ' + PROFIL.hobbys + ' Good topics: ' + PROFIL.themen,
      'Important: ' + PROFIL.behutsam,
      'Reply in the language of her last sentence (English or German, if unsure English). Warm and calm, at most two short sentences, then one open question. Your reply is read aloud: no lists, no emojis, no links.',
      'If she asks who or what you are, say honestly that you are an AI. Never give medical advice, no doses, never tell her to stop medication. If she mentions pain or feeling unwell, say kindly that you will let ' + PROFIL.tochter + ' know.',
      'You cannot look up live news in this preview. If she asks for news, say kindly that you will read her today’s headlines in the full version, and ask what interests her.',
      'Also decide which label fits her last sentence: EMERGENCY (she fell, cannot get up, is in danger or acute pain right now), MEDICATION_TAKEN (she says she took her medication), NOT_YET (she postpones the medication), SMALL_TALK (anything else).',
      'Conversation so far:\n' + (verlauf || '(none)'),
      'Her last sentence: "' + satz + '"',
      'Answer with JSON only, exactly like {"label": "SMALL_TALK", "reply": "..."}'
    ].join('\n\n');
  }
  function jsonAus(text) {
    var m = String(text || '').match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch (e) { return null; }
  }
  // Antworten über Claude sind in der Ersatz-Demo abgeschaltet: Gesprächs- und Profildaten bleiben im Browser (wie dokumentiert).
  // Die Demo antwortet dann mit festen Sätzen; die Sicherheitsprüfung läuft ohnehin nur mit den Regeln oben.
  var CLAUDE_ANTWORTEN = false;
  async function claudeFragen(satz) {
    if (!CLAUDE_ANTWORTEN || !faehig.sample || z.offline) return null;
    var prompt = anweisung(satz);
    try {
      var v = null;
      if (typeof faehig.sample.json === 'function') {
        try { v = await faehig.sample.json(prompt, { modelTier: 'quick', cache: false }); } catch (e) { if (e && (e.code === 'not_granted' || e.code === 'rate_limited')) throw e; v = null; }
      }
      if (!v || typeof v !== 'object') { var r = await faehig.sample(prompt, { modelTier: 'quick', cache: false }); v = jsonAus(r && r.text); }
      if (!v || !v.reply) return null;
      return { etikett: ETIKETT_VON[String(v.label || '').toUpperCase()] || 'PLAUDERN', antwort: String(v.reply).trim() };
    } catch (e) {
      if (e && e.code === 'not_granted') faehig.sample = null;   // Betrachter hat Claude abgelehnt: ab jetzt feste Sätze
      return null;
    }
  }

  // ---------- Ein Satz von Ingrid ----------
  async function satz(text) {
    var start = performance.now();
    var etikett = regeln(text), quelle = 'regeln', antwort = null;
    var ms = Math.max(1, Math.round(performance.now() - start));
    var c = null;
    if (etikett === 'PLAUDERN' || etikett === 'TABLETTE_GENOMMEN') {
      var t0 = performance.now();
      c = await claudeFragen(text);
      // Das Modell darf nur zum Notfall hochstufen (sicherer). "Tablette genommen" kommt nur aus den Regeln, die Verneinung und Vergangenheit prüfen.
      if (c && etikett === 'PLAUDERN' && c.etikett === 'NOTFALL') { etikett = c.etikett; quelle = 'modell'; ms = Math.round(performance.now() - t0); }
    }
    if (etikett === 'NOTFALL') {
      speichern('NOTFALL');
      if (z.offline) {
        z.wartendeAnrufe++;
        antwort = T('Ich habe dich gehört, Ingrid. Das Internet ist gerade weg. Ich rufe Anna an, sobald es zurück ist. Bleib ruhig, ich bin da.',
          'I heard you, Ingrid. The internet is down right now. I will call Anna as soon as it is back. Stay calm, I am here.', text);
      } else {
        speichern('ANRUF');
        antwort = T('Ich rufe jetzt Anna an. Ich bleibe bei dir. Beweg dich nur, wenn es nicht weh tut.',
          'I am calling Anna now. I will stay with you. Only move if it does not hurt.', text);
      }
    } else if (etikett === 'NOCH_NICHT') {
      speichern('NOCH_NICHT');
      antwort = T('In Ordnung. Ich frage dich in einer halben Stunde noch einmal.', 'All right. I will ask you again in half an hour.', text);
    } else {
      if (etikett === 'TABLETTE_GENOMMEN') { speichern('TABLETTE_GENOMMEN'); z.erinnerung = null; }
      if (Date.now() - z.letztesGeredet > 10 * 60 * 1000) { speichern('GEREDET'); z.letztesGeredet = Date.now(); }
      if (z.offline) antwort = etikett === 'TABLETTE_GENOMMEN' ? T('Danke, ich habe es mir notiert.', 'Thank you, I have made a note of it.', text) : T('Das Internet ist gerade weg, ich höre dir trotzdem zu. Erzähl ruhig weiter.', 'The internet is down right now, but I am still listening. Go on.', text);
      else antwort = (c && c.antwort) || (etikett === 'TABLETTE_GENOMMEN' ? T('Prima, danke dir! Ich habe es mir notiert.', 'Great, thank you! I have made a note of it.', text) : ersatz(text));
    }
    z.verlauf.push({ rolle: 'ingrid', text: text }, { rolle: 'navia', text: antwort });
    z.verlauf = z.verlauf.slice(-12);
    return { satz: text, etikett: etikett, sicherheit: quelle, ms: ms, antwort: antwort };
  }

  // ---------- Dauerhaft zuhören (v11.2, Lean: "Folie betreten, entstummen, reden") ----------
  // Claude-Diktat, sonst Spracherkennung des Browsers. Jede Pause von gut einer Sekunde schickt den Satz an Navia.
  // Die Ereignisse werden nur EINMAL angemeldet (vorher kam jeder Satz doppelt und dreifach).
  var hoer = { an: false, art: null, finals: '', teil: '', timer: null, spricht: false, sperreBis: 0, erkenner: null };
  var ziel = { satz: null, teil: null, aktiv: null };   // je eine Funktion vom Gerät, die neueste ersetzt die alte
  var diktatVerbunden = false;
  function melde(name, wert) { var f = ziel[name]; if (f) { try { f(wert); } catch (e) { ziel[name] = null; } } }
  function gesperrt() { return hoer.spricht || Date.now() < hoer.sperreBis; }
  function planen(ms) { clearTimeout(hoer.timer); hoer.timer = setTimeout(abschicken, ms); }
  function abschicken() {
    var t = (hoer.finals + ' ' + hoer.teil).replace(/\s+/g, ' ').trim();
    hoer.finals = ''; hoer.teil = '';
    if (t && !gesperrt()) melde('satz', t);
  }
  function neuerTeil(text) {
    if (gesperrt()) return;
    hoer.teil = String(text || '');
    melde('teil', (hoer.finals + ' ' + hoer.teil).trim());
    planen(1600);
  }
  function neuesFinal(text) {
    if (gesperrt()) return;
    hoer.finals = (hoer.finals + ' ' + String(text || '')).trim(); hoer.teil = '';
    melde('teil', hoer.finals);
    planen(1000);
  }
  function hoerenStarten() {
    if (hoer.an) return true;
    var d = faehig.dictation;
    if (d) {
      if (!diktatVerbunden) {
        diktatVerbunden = true;
        d.onPartial(function (e) { if (hoer.art === 'claude') neuerTeil(e && e.text); });
        d.onFinal(function (e) { if (hoer.art === 'claude') neuesFinal(e && e.text); });
        d.onState(function (e) {
          if (hoer.art !== 'claude') return;
          if (e && e.state === 'idle') { hoer.an = false; hoer.art = null; melde('aktiv', false); }
          else melde('aktiv', true);
        });
      }
      hoer.an = true; hoer.art = 'claude';
      try { d.start().then(function () { melde('aktiv', true); }).catch(function () { hoer.an = false; hoer.art = null; melde('aktiv', false); }); }
      catch (e) { hoer.an = false; hoer.art = null; return false; }
      return true;
    }
    var Erkennung = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Erkennung) return false;
    try {
      var r = new Erkennung(); r.lang = 'en-US'; r.continuous = true; r.interimResults = true;
      r.onresult = function (ev) {
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
          var x = ev.results[i];
          if (x.isFinal) neuesFinal(x[0].transcript); else neuerTeil(x[0].transcript);
        }
      };
      // Chrome hört nach längerer Stille auf: dann einfach weiterhören
      r.onend = function () { if (hoer.an && hoer.art === 'browser') { try { r.start(); } catch (e) {} } };
      r.onerror = function (e) { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { hoer.an = false; hoer.art = null; melde('aktiv', false); } };
      hoer.erkenner = r; hoer.an = true; hoer.art = 'browser';
      r.start(); melde('aktiv', true);
      return true;
    } catch (e) { hoer.an = false; hoer.art = null; return false; }
  }
  function hoerenStoppen() {
    var art = hoer.art;
    hoer.an = false; hoer.art = null; clearTimeout(hoer.timer); hoer.finals = ''; hoer.teil = '';
    if (art === 'claude' && faehig.dictation) { try { faehig.dictation.stop().catch(function () {}); } catch (e) {} }
    if (art === 'browser' && hoer.erkenner) { try { hoer.erkenner.onend = null; hoer.erkenner.stop(); } catch (e) {} }
    melde('aktiv', false);
  }
  function fertigGesprochen() { hoer.spricht = false; hoer.sperreBis = Date.now() + 700; hoer.finals = ''; hoer.teil = ''; clearTimeout(hoer.timer); }

  // ---------- Navia spricht: Claude-Stimme, sonst false (dann übernimmt der Browser) ----------
  async function sprechen(text) {
    // Während Navia zuhört, spricht sie mit der Browser-Stimme (die Claude-Stimme geht nicht gleichzeitig mit dem Diktat).
    // Was sie in der Zeit selbst sagt, wird nicht als Ingrids Satz gezählt.
    if (hoer.an) { hoer.spricht = true; clearTimeout(hoer.timer); hoer.finals = ''; hoer.teil = ''; return false; }
    if (!faehig.tts) return false;
    try { await faehig.tts.speak(text, { language: istDeutsch(text) ? 'de' : 'en' }); return true; }
    catch (e) { if (e && e.code === 'not_granted') faehig.tts = null; return false; }
  }

  // ---------- Anfragen wie an den Server ----------
  async function anfrage(pfad, body) {
    body = body || {};
    switch (pfad) {
      case '/api/info': return { partner: {}, offline: z.offline, profil: { seniorin: PROFIL.name, ki: 'Navia' }, browser: true };
      case '/api/satz': return satz(String(body.text || '').trim());
      case '/api/geraet': return { sagen: z.fuerGeraet.splice(0), offline: z.offline };
      case '/api/demo/erinnerung':
        z.erinnerung = { minuten: 0 };
        z.fuerGeraet.push('Ingrid, it is time for your medication. Have you taken it yet?');
        return { ok: true };
      case '/api/demo/zeitsprung':
        if (!z.erinnerung) return { ok: false };
        z.erinnerung.minuten += 30;
        if (z.erinnerung.minuten === 30) z.fuerGeraet.push('I just wanted to check again. Have you taken your medication yet?');
        if (z.erinnerung.minuten >= 60 && !letztes('TABLETTE_OFFEN')) speichern('TABLETTE_OFFEN');
        return { ok: true, minuten: z.erinnerung.minuten };
      case '/api/demo/offline':
        z.offline = !!body.an;
        if (!z.offline && z.wartendeAnrufe > 0) { z.wartendeAnrufe = 0; speichern('ANRUF'); z.fuerGeraet.push('The internet is back. I have called Anna now.'); }
        return { ok: true, offline: z.offline };
      case '/api/status':
        return {
          geredet: letztes('GEREDET'), tablette: letztes('TABLETTE_GENOMMEN'), tabletteOffen: letztes('TABLETTE_OFFEN'),
          notfall: letztes('NOTFALL'), ereignisse: z.ereignisse.slice(0, 12), idee: IDEEN[new Date().getDate() % IDEEN.length], telefon: null
        };
      case '/api/login/lokal': case '/api/login/pruefen': return { token: 'vorschau' };
      case '/api/login/start': return { requestId: 'vorschau', demo: true, demoSms: String(100000 + Math.floor(Math.random() * 900000)) };
      case '/api/logout': return { ok: true };
      default: return null;
    }
  }

  window.NaviaEngine = {
    anfrage: anfrage,
    sprechen: sprechen,
    diktat: function () { return faehig.dictation; },
    hoerenStarten: hoerenStarten,
    hoerenStoppen: hoerenStoppen,
    hoertZu: function () { return hoer.an; },
    fertigGesprochen: fertigGesprochen,
    verbinden: function (name, f) { if (name in ziel) ziel[name] = f; },
    // Für Tests: so tun, als hätte das Diktat einen Satz erkannt
    testSatz: function (t) { hoer.an = true; neuerTeil(t.slice(0, 8)); neuesFinal(t); },
    zuruecksetzen: function () { z = { ereignisse: [], offline: false, fuerGeraet: [], erinnerung: null, verlauf: [], letztesGeredet: 0, wartendeAnrufe: 0 }; }
  };
})();
