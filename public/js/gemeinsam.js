// Gemeinsam für alle Seiten: Sprache (Englisch, Deutsch mit ?lang=de) und Klicker-Weiterleitung fürs Pitch-Deck.

window.Navia = (function () {
  const lang = new URLSearchParams(location.search).get('lang') === 'de' ? 'de' : 'en';
  document.documentElement.lang = lang;

  const TEXTE = {
    en: {
      // Gerät
      sprechen: 'Press to talk', hoert: 'Listening', denkt: 'Thinking', spricht: 'Speaking', alarm: 'Emergency',
      untertitelHinweis: 'Subtitles for the demo. The real Navia has no screen.',
      mitInternet: 'Online', ohneInternet: 'Offline',
      erinnerung: 'Reminder 18:00', spulen: '+30 min', internetAus: 'Internet off', internetAn: 'Internet on', neu: 'Reset',
      tippen: 'Type what Ingrid says and press Enter',
      lokal: 'on the device', regeln: 'rules (no model)',
      saetze: ['Tell me about the 1972 Olympics!', "What's new in Berlin today?", "Yes, I've taken my pill.", "I fell and I can't get up.", 'Later, not now.'],
      labels: { NOTFALL: 'Emergency', TABLETTE_GENOMMEN: 'Pill taken', NOCH_NICHT: 'Not yet', PLAUDERN: 'Chat' },
      // App neu (Familie)
      wort: { gut: ['ALL', 'GOOD'], still: ['QUIET', 'SO FAR'], tablette: ['PILL', 'OPEN'], notfall: ['HELP', 'NOW'] },
      aktualisiert: (t) => `Updated from Navia at ${t}`, zuletztVerbunden: (t) => `Last update from Navia at ${t}`,
      tablettePille: 'Pill',
      titel: { gut: ['Mum is doing ', 'fine', ' today.'], still: ['No word from ', 'Mum', ' yet today.'], tablette: ["Mum's pill is ", 'still open', '.'], notfall: ['Mum ', 'needs help', ' now.'] },
      loginTitel: ['Know ', 'Mum is fine', ', at a glance.'],
      geredetUm: (t) => `Talked ${t}`, tabletteUm: (t) => `Pill ${t}`, tabletteOffenChip: 'Pill open', keinAlarm: 'No alarms', alarmChip: 'Emergency',
      noch: 'not yet', checks: 'checks', checkTitel: "Today's check",
      checkSatz: (n) => n === 3 ? 'Talked, pill taken, no alarms. A calm day.' : n === 0 ? 'Navia has not heard from her yet today.' : `${n} of 3 done so far.`,
      wohnzimmer: 'Living room', online: 'Online', offline: 'Offline',
      deineNavia: "Mum's Navia", drehen: 'Drag to turn', deine: 'Hers',
      datenZeilen: { status: 'Status', sicherheit: 'Safety check', sicherheitWert: 'On the device, works offline', stimme: 'Voice', stimmeWert: 'Nele (German), Everly (English)', sprache: 'Language', spracheWert: 'Answers in the language she speaks', erinnerung: 'Next reminder', raum: 'Room' },
      profilKlein: 'Profile', profilTitel: 'Who Mum is', profilText: 'Navia uses this to talk with her. You never see what she tells Navia.',
      felder: { medikament: 'Medication', uhrzeit: 'Time', erinnerungen: 'Memories', hobbys: 'Hobbies', themen: 'Topics she loves', tabu: 'Never bring up' },
      speichern: 'Save', gespeichert: 'Saved', alsIhre: 'This is the one she has', ihreFarbe: 'Saved as hers', nHeute: 'Today', nProfil: 'Profile', leer: 'Nothing yet today. Navia lets you know when something happens.',
      // App
      mum: 'Mum', fuerFamilie: 'For the family', deineNummer: 'Your mobile number', codeSenden: 'Send code by SMS',
      codeAusSms: 'Code from the SMS', anmelden: 'Sign in', andereNummer: 'Use another number',
      zweiSchritte: 'Two-step sign-in with Vonage Verify', nachrichten: 'Messages', jetzt: 'now',
      smsText: (c) => `Your Navia code: ${c}. Don't share it.`, demoSms: 'Demo SMS (Vonage not connected)',
      allesGut: 'All good today', tabletteOffen: 'Medication still open', hilfe: 'Mum needs help', still: 'Nothing heard yet',
      zuletzt: (t) => `Last talked at ${t}`, nochNichtGeredet: 'Navia has not heard from her yet today.',
      tabletteSatz: (t) => `Navia reminded her at ${t}. No answer yet.`,
      notfallSatz: (t, gemeldet) => gemeldet ? `At ${t} she said she needs help. Navia has called you.` : `At ${t} she said she needs help. Navia is calling you.`,
      anrufen: 'Call Mum', erledigt: "I'm on it, end alarm",
      geredet: 'Talked', tablette: 'Medication', offen: 'Open', idee: "Idea for today's call", heute: 'Today',
      privat: 'You never see what Mum talks about.', abmelden: 'Sign out',
      ereignis: {
        geredet: 'Talked with Navia', tablette_genommen: 'Medication taken', erinnerung: 'Navia reminded her',
        nachfrage: 'Navia asked again', tablette_offen: 'Medication still open', notfall: 'Emergency detected',
        anna_angerufen: 'Navia called you', anna_sms: 'Navia texted you', notfall_erledigt: 'Alarm ended',
      },
    },
    de: {
      sprechen: 'Drücken und sprechen', hoert: 'Ich höre zu', denkt: 'Moment', spricht: 'Ich spreche', alarm: 'Notfall',
      untertitelHinweis: 'Untertitel nur für die Demo. Die echte Navia hat keinen Bildschirm.',
      mitInternet: 'Online', ohneInternet: 'Ohne Internet',
      erinnerung: 'Erinnerung 18:00', spulen: '+30 Min.', internetAus: 'Internet aus', internetAn: 'Internet an', neu: 'Neu',
      tippen: 'Satz von Ingrid eintippen und Enter drücken',
      lokal: 'auf dem Gerät', regeln: 'Regeln (ohne Modell)',
      saetze: ['Erzähl mir von Olympia 1972!', 'Was gibt es Neues in Berlin?', 'Ja, die Tablette hab ich genommen.', 'Ich bin gestürzt und komm nicht hoch.', 'Später, nicht jetzt.'],
      labels: { NOTFALL: 'Notfall', TABLETTE_GENOMMEN: 'Tablette genommen', NOCH_NICHT: 'Noch nicht', PLAUDERN: 'Plaudern' },
      wort: { gut: ['ALLES', 'GUT'], still: ['NOCH', 'STILL'], tablette: ['TABLETTE', 'OFFEN'], notfall: ['HILFE', 'JETZT'] },
      aktualisiert: (t) => `Aktualisiert von Navia um ${t}`, zuletztVerbunden: (t) => `Letzte Nachricht von Navia um ${t}`,
      tablettePille: 'Tablette',
      titel: { gut: ['Mama geht es heute ', 'gut', '.'], still: ['Heute noch nichts von ', 'Mama', ' gehört.'], tablette: ['Mamas Tablette ist ', 'noch offen', '.'], notfall: ['Mama ', 'braucht Hilfe', '.'] },
      loginTitel: ['Auf einen Blick: ', 'Mama geht es gut', '.'],
      geredetUm: (t) => `Geredet ${t}`, tabletteUm: (t) => `Tablette ${t}`, tabletteOffenChip: 'Tablette offen', keinAlarm: 'Kein Alarm', alarmChip: 'Notfall',
      noch: 'noch nicht', checks: 'erledigt', checkTitel: 'Tages-Check',
      checkSatz: (n) => n === 3 ? 'Geredet, Tablette genommen, kein Alarm. Ein ruhiger Tag.' : n === 0 ? 'Navia hat heute noch nichts von ihr gehört.' : `${n} von 3 bisher erledigt.`,
      wohnzimmer: 'Wohnzimmer', online: 'Online', offline: 'Offline',
      deineNavia: 'Mamas Navia', drehen: 'Zum Drehen ziehen', deine: 'Ihre',
      datenZeilen: { status: 'Status', sicherheit: 'Notfall-Check', sicherheitWert: 'Auf dem Gerät, auch offline', stimme: 'Stimme', stimmeWert: 'Nele (deutsch), Everly (englisch)', sprache: 'Sprache', spracheWert: 'Antwortet in ihrer Sprache', erinnerung: 'Nächste Erinnerung', raum: 'Raum' },
      profilKlein: 'Profil', profilTitel: 'Wer Mama ist', profilText: 'Damit redet Navia mit ihr. Was sie Navia erzählt, siehst du nie.',
      felder: { medikament: 'Medikament', uhrzeit: 'Uhrzeit', erinnerungen: 'Erinnerungen', hobbys: 'Hobbys', themen: 'Lieblingsthemen', tabu: 'Nie ansprechen' },
      speichern: 'Speichern', gespeichert: 'Gespeichert', alsIhre: 'Diese Farbe hat sie', ihreFarbe: 'Als ihre gespeichert', nHeute: 'Heute', nProfil: 'Profil', leer: 'Heute noch nichts. Navia meldet sich, wenn etwas passiert.',
      mum: 'Mama', fuerFamilie: 'Für die Familie', deineNummer: 'Deine Handynummer', codeSenden: 'Code per SMS schicken',
      codeAusSms: 'Code aus der SMS', anmelden: 'Anmelden', andereNummer: 'Andere Nummer nehmen',
      zweiSchritte: 'Anmeldung in zwei Schritten mit Vonage Verify', nachrichten: 'Nachrichten', jetzt: 'jetzt',
      smsText: (c) => `Dein Navia-Code: ${c}. Nicht weitergeben.`, demoSms: 'Demo-SMS (Vonage nicht verbunden)',
      allesGut: 'Heute alles gut', tabletteOffen: 'Tablette noch offen', hilfe: 'Mama braucht Hilfe', still: 'Noch nichts gehört',
      zuletzt: (t) => `Zuletzt geredet um ${t}`, nochNichtGeredet: 'Navia hat heute noch nichts von ihr gehört.',
      tabletteSatz: (t) => `Navia hat sie um ${t} erinnert. Noch keine Antwort.`,
      notfallSatz: (t, gemeldet) => gemeldet ? `Um ${t} hat sie gesagt, dass sie Hilfe braucht. Navia hat dich angerufen.` : `Um ${t} hat sie gesagt, dass sie Hilfe braucht. Navia ruft dich an.`,
      anrufen: 'Mama anrufen', erledigt: 'Ich kümmere mich, Alarm beenden',
      geredet: 'Geredet', tablette: 'Tablette', offen: 'Offen', idee: 'Idee für deinen Anruf heute', heute: 'Heute',
      privat: 'Du siehst nie, worüber Mama redet.', abmelden: 'Abmelden',
      ereignis: {
        geredet: 'Mit Navia geredet', tablette_genommen: 'Tablette genommen', erinnerung: 'Navia hat erinnert',
        nachfrage: 'Navia hat nachgefragt', tablette_offen: 'Tablette noch offen', notfall: 'Notfall erkannt',
        anna_angerufen: 'Navia hat dich angerufen', anna_sms: 'Navia hat dir geschrieben', notfall_erledigt: 'Alarm beendet',
      },
    },
  };

  const t = TEXTE[lang];

  // Die sechs Farben von Navia (wie im Pitch)
  const FARBEN = [
    { id: 'abendpflaume', hex: '#4B2A42', en: 'Evening plum', de: 'Abendpflaume' },
    { id: 'burgunder', hex: '#5A2329', en: 'Burgundy', de: 'Burgunder' },
    { id: 'waldsamt', hex: '#29402F', en: 'Forest velvet', de: 'Waldsamt' },
    { id: 'tiefsee', hex: '#1F4950', en: 'Deep sea', de: 'Tiefsee' },
    { id: 'mitternacht', hex: '#1F2A43', en: 'Midnight', de: 'Mitternacht' },
    { id: 'creme', hex: '#DFCDAE', en: 'Cream', de: 'Creme' },
  ];
  const uhr = (iso) => new Date(iso).toLocaleTimeString(lang === 'de' ? 'de-DE' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

  // Klicker im Pitch-Deck: Läuft die Seite in einem Rahmen, Blättern an das Deck weitergeben
  if (window.top !== window) {
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const weiter = ['PageDown', 'ArrowRight'].includes(e.key);
      const zurueck = ['PageUp', 'ArrowLeft'].includes(e.key);
      if (weiter || zurueck) {
        e.preventDefault();
        window.top.postMessage({ navia: weiter ? 'weiter' : 'zurueck' }, '*');
      }
    });
  }

  return { lang, t, uhr, FARBEN };
})();
