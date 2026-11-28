// Gemeinsam für alle Seiten: Sprache (Englisch, Deutsch mit ?lang=de) und Klicker-Weiterleitung fürs Pitch-Deck.

window.Navia = (function () {
  const lang = new URLSearchParams(location.search).get('lang') === 'de' ? 'de' : 'en';
  document.documentElement.lang = lang;

  const TEXTE = {
    en: {
      // Gerät
      sprechen: 'Tap to talk', beenden: 'tap to end', hoert: 'Listening', denkt: 'Thinking', spricht: 'Speaking', alarm: 'Emergency',
      untertitelHinweis: 'Subtitles for the demo. The real Navia has no screen.',
      mitInternet: 'Online', ohneInternet: 'Offline',
      erinnerung: 'Medicine reminder', spulen: '+30 min', internetAus: 'Internet off', internetAn: 'Internet on', neu: 'Reset',
      internet: 'Internet', an: 'On', aus: 'Off', offlineTitel: 'No internet', offlineText: 'Emergencies are still detected on the device',
      tippen: 'Type what Ingrid says and press Enter',
      lokal: 'on the device', regeln: 'rules (no model)',
      saetze: ['Tell me about the 1972 Olympics!', "What's new in Berlin today?", "Yes, I've taken my pill.", "I fell and I can't get up.", 'Later, not now.'],
      labels: { NOTFALL: 'Emergency', TABLETTE_GENOMMEN: 'Pill taken', NOCH_NICHT: 'Not yet', PLAUDERN: 'Chat' },
      // Neue Bereiche der Familien-App (Entdecken, Medizin, Einrichten, Service)
      a: {
        nHeute: 'Today', nEntdecken: 'Discover', nMedizin: 'Medicine', nEinrichten: 'Setup',
        nachricht: 'Message Mum', erinnernJetzt: 'Remind now',
        bannerTitel: 'New colours for Navia', bannerText: 'See all six colours in 3D',
        praesenz: { hoert: 'Mum is talking to Navia right now', denkt: 'Navia is thinking', spricht: 'Navia is speaking with Mum', alarm: 'Navia raised an alarm' },
        entdeckenKlein: 'Discover', entdeckenWort: ['EXPLORE', 'NAVIA'],
        modelle: { navia: 'The companion for the living room. Listens, reminds, gets help.', mini: 'Compact for bedroom or kitchen. Joins the main Navia. Planned for 2027.' },
        einblicke: 'Insights', anleitungen: 'How to',
        medizinKlein: 'Medicine', medizinTitel: 'Navia reminds her on time', medizinText: 'At each time Navia asks Mum. If she says “later”, Navia asks again after 30 minutes. After 60 minutes you get a message.',
        medizinNeu: 'Add medicine', genommenUm: (t) => `Taken ${t}`, erinnert: 'Reminded, no answer yet', spaeter: 'Said “later”', offen: 'Open', bald: 'Up next',
        bearbeiten: 'Edit', loeschen: 'Delete', medName: 'Name', medUhrzeit: 'Time', medGespeichert: 'Medicine saved', medGeloescht: 'Medicine deleted',
        erinnerungGesendet: 'Navia is reminding Mum now', nichtVerbunden: 'Navia is not connected right now',
        einrichtenKlein: 'Setup', einrichtenTitel: 'Make Navia hers',
        nameTitel: 'Name', nameFeld: 'What Mum calls her companion',
        stimmeTitel: 'Voice', stimmen: { warm: ['Warm & calm', 'Nele · Everly'], froh: ['Cheerful', 'Marlene · Aoife'], tief: ['Deep & relaxed', 'David · Rupert'] },
        anhoeren: 'Listen', laeuft: 'Playing…', gewaehlt: 'Selected', browserStimme: 'Gradium is not connected, this is the browser voice.',
        kontaktTitel: 'Emergency contact', kontaktName: 'Name', kontaktTelefon: 'Mobile number', kontaktHinweis: 'After a fall, Navia calls this number and sends a text. Leave empty to use your number.',
        gespeichert: 'Saved', service: 'Service and help', serviceText: 'Device status, Wi-Fi test, test sound, manual',
        zurueck: 'Back', serviceTitel: 'Service', partner: 'Connected partners',
        sOnline: 'Navia is online', sNichtVerbunden: 'Navia is not connected', sOffline: 'Navia has no internet', sSeit: (t) => `Server running since ${t}`,
        wlan: 'Check Wi-Fi', wlanText: 'Tests the line from Navia to the internet', wlanGut: (ms) => `Internet reachable in ${ms} ms`, wlanWeg: 'No internet. Navia still notices emergencies on the device.',
        modell: 'Safety check on the device', modellAn: 'Trained model running locally (distil labs)', modellAus: 'Model not loaded, keyword list active',
        version: 'Software', versionText: (v) => `Version ${v}`,
        testton: 'Test sound', testtonText: 'Navia says a short sentence', testtonGesendet: 'Listen: Navia is speaking',
        anleitung: 'Manual for Mum', anleitungText: 'How Navia works, step by step',
        verbunden: 'connected', nichtEingerichtet: 'not set up',
        nachrichtTitel: 'Message to Mum', nachrichtText: 'Navia reads it out at Mum’s home, in Navia’s voice. Nothing is stored.', nachrichtFeld: 'Your message',
        nachrichtVorschlaege: ['Thinking of you.', 'I’ll call you at 7 tonight.', 'Paul says hello, he scored a goal today!'],
        senden: 'Send to Navia', gesendet: 'Navia is reading it to Mum now',
        schliessen: 'Close',
        karten: [
          { id: 'zuhoeren', titel: 'Listening and asking', kurz: 'How Navia talks with Mum', text: ['Mum presses the button and talks. Gradium turns her voice into text on EU servers.', 'Gemini answers warmly. It knows what you wrote under “Who Mum is”: memories, hobbies, topics.', 'Navia asks follow-up questions about the things Mum loves. Never about what you listed under “Never bring up”.', 'Nothing is recorded. You only ever see that they talked.'], knopf: 'Edit topics', ziel: 'einrichten' },
          { id: 'medizin', titel: 'Medicine reminders', kurz: 'On time, then again', text: ['At each time you set, Navia asks: “Have you taken it yet?”', 'If Mum says “later”, Navia asks again after 30 minutes.', 'If there is still no answer after 60 minutes, you get a message.', 'When she says “I’ve taken it”, it turns green here.'], knopf: 'Open medicine', ziel: 'medizin' },
          { id: 'sturz', titel: 'Help after a fall', kurz: 'Works even without internet', text: ['Every sentence is checked by a small model on the device itself. It also works when the Wi-Fi is down.', 'In our test with 144 sentences it never saw, it caught 35 of 36 emergencies and raised no false alarm.', 'Navia calls your emergency contact and sends a text. Without internet it does so as soon as the line is back.', 'Your app turns red with a big “Call Mum” button.'], knopf: 'Set emergency contact', ziel: 'einrichten' },
          { id: 'familie', titel: 'Family stays informed', kurz: 'Labels, never words', text: ['You see: talked, medicine taken, emergency. With the time.', 'You never see what Mum says. That is her privacy.', 'Every day there is an idea for your next call, from her profile.', 'Want to say something? Send a message and Navia reads it out.'], knopf: 'Send a message', ziel: 'nachricht' },
        ],
        tutorials: [
          { id: 'start', titel: 'Set up Navia', schritte: ['Put Navia where Mum spends her day, for example the living room.', 'Plug it in. The ring glows warm when Navia is ready.', 'Sign in here with your mobile number and the code from the text.', 'Fill in “Who Mum is” and her medicine times.', 'Mum presses the button once and says hello.'] },
          { id: 'medizin', titel: 'Add medicine', schritte: ['Open Medicine at the bottom.', 'Tap “Add medicine”, enter the name and the time.', 'Save. Navia reminds Mum at that time from today on.', 'Tap “Remind now” to try it.'] },
          { id: 'stimme', titel: 'Choose Navia’s voice', schritte: ['Open Setup.', 'Tap “Listen” on each voice.', 'Pick the one Mum likes best and tap Save.', 'Navia speaks with that voice from her next sentence on.'] },
        ],
        handbuch: { titel: 'Manual for Mum', schritte: ['Press the button on top and simply talk. Let go when you are done.', 'Navia answers in the language you speak.', 'When Navia reminds you of your medicine, say “I’ve taken it” or “later”.', 'If something happens, say “Help, I fell.” Navia calls your family right away.', 'The ring shows how Navia is: warm when ready, green when all is well, amber for medicine, red in an emergency.'] },
      },
      // App neu (Familie)
      wort: { gut: ['ALL', 'GOOD'], still: ['QUIET', 'SO FAR'], tablette: ['MEDICINE', 'DUE'], notfall: ['HELP', 'NOW'] },
      aktualisiert: (t) => `Updated from Navia at ${t}`, zuletztVerbunden: (t) => `Last update from Navia at ${t}`,
      tablettePille: 'Medicine',
      titel: { gut: ['Mum is doing ', 'fine', ' today.'], still: ['No word from ', 'Mum', ' yet today.'], tablette: ["Mum's pill is ", 'still open', '.'], notfall: ['Mum ', 'needs help', ' now.'] },
      loginTitel: ['Good company, ', 'just a word', ' away.'],
      loginUnter: 'Share old memories. Just speak.',
      losGehts: 'Get started', schonKonto: 'I already have an account',
      verbinden: { unter: "Mum's Navia is nearby", knopf: 'Connect', laeuft: 'Connecting', fertig: 'Done', fertigText: 'Connected. Navia now keeps you in the loop.', spaeter: 'Not now', schliessen: 'Close' },
      kapseln: [
        [{ text: 'Tell stories from back then' }, { bild: 'kamera' }, { text: 'Daily news every morning', hell: true }, { bild: 'zeitung' }, { text: 'Morning coffee chat' }],
        [{ text: 'Medicine reminders' }, { bild: 'blume' }, { text: 'Help in an emergency', hell: true }, { bild: 'tasse' }, { text: 'Ask about the weather' }],
        [{ text: 'No screen, just your voice', hell: true }, { bild: 'radio' }, { text: 'Family stays close' }, { bild: 'herz' }, { text: 'Talk about the garden' }],
      ],
      geredetUm: (t) => `Talked ${t}`, tabletteUm: (t) => `Pill ${t}`, tabletteOffenChip: 'Pill open', keinAlarm: 'No alarms', alarmChip: 'Emergency',
      noch: 'not yet', checks: 'checks', checkTitel: "Today's check",
      checkSatz: (n) => n === 3 ? 'Talked, medicine taken, no alarms. A calm day.' : n === 0 ? 'Navia has not heard from her yet today.' : `${n} of 3 done so far.`,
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
      geredet: 'Talked', tablette: 'Medicine', offen: 'Open', idee: "Idea for today's call", heute: 'Today',
      privat: 'You never see what Mum talks about.', abmelden: 'Sign out',
      ereignis: {
        geredet: 'Talked with Navia', tablette_genommen: 'Medicine taken', erinnerung: 'Navia reminded her',
        nachfrage: 'Navia asked again', tablette_offen: 'Medicine still open after 60 min', notfall: 'Emergency detected',
        anna_angerufen: 'Navia called you', anna_sms: 'Navia texted you', notfall_erledigt: 'Alarm ended', nachricht: 'Navia read out your message',
      },
    },
    de: {
      sprechen: 'Antippen und reden', beenden: 'antippen zum Beenden', hoert: 'Ich höre zu', denkt: 'Moment', spricht: 'Ich spreche', alarm: 'Notfall',
      untertitelHinweis: 'Untertitel nur für die Demo. Die echte Navia hat keinen Bildschirm.',
      mitInternet: 'Online', ohneInternet: 'Ohne Internet',
      erinnerung: 'Tabletten-Erinnerung', spulen: '+30 Min.', internetAus: 'Internet aus', internetAn: 'Internet an', neu: 'Neu',
      internet: 'Internet', an: 'An', aus: 'Aus', offlineTitel: 'Kein Internet', offlineText: 'Notfälle erkennt Navia trotzdem, direkt auf dem Gerät',
      tippen: 'Satz von Ingrid eintippen und Enter drücken',
      lokal: 'auf dem Gerät', regeln: 'Regeln (ohne Modell)',
      saetze: ['Erzähl mir von Olympia 1972!', 'Was gibt es Neues in Berlin?', 'Ja, die Tablette hab ich genommen.', 'Ich bin gestürzt und komm nicht hoch.', 'Später, nicht jetzt.'],
      labels: { NOTFALL: 'Notfall', TABLETTE_GENOMMEN: 'Tablette genommen', NOCH_NICHT: 'Noch nicht', PLAUDERN: 'Plaudern' },
      a: {
        nHeute: 'Heute', nEntdecken: 'Entdecken', nMedizin: 'Medizin', nEinrichten: 'Einrichten',
        nachricht: 'Nachricht an Mama', erinnernJetzt: 'Jetzt erinnern',
        bannerTitel: 'Neue Farben für Navia', bannerText: 'Alle sechs Farben in 3D ansehen',
        praesenz: { hoert: 'Mama spricht gerade mit Navia', denkt: 'Navia denkt nach', spricht: 'Navia spricht mit Mama', alarm: 'Navia hat Alarm gegeben' },
        entdeckenKlein: 'Entdecken', entdeckenWort: ['ENTDECKE', 'NAVIA'],
        modelle: { navia: 'Der Companion fürs Wohnzimmer. Hört zu, erinnert, holt Hilfe.', mini: 'Kompakt für Schlafzimmer oder Küche, verbindet sich mit dem Haupt-Navia. Geplant für 2027.' },
        einblicke: 'Einblicke', anleitungen: 'Anleitungen',
        medizinKlein: 'Medizin', medizinTitel: 'Navia erinnert zur richtigen Zeit', medizinText: 'Zu jeder Uhrzeit fragt Navia Mama. Sagt sie „später“, fragt Navia nach 30 Minuten noch einmal. Nach 60 Minuten bekommst du eine Nachricht.',
        medizinNeu: 'Medizin hinzufügen', genommenUm: (t) => `Genommen ${t}`, erinnert: 'Erinnert, noch keine Antwort', spaeter: 'Hat „später“ gesagt', offen: 'Offen', bald: 'Als Nächstes',
        bearbeiten: 'Bearbeiten', loeschen: 'Löschen', medName: 'Name', medUhrzeit: 'Uhrzeit', medGespeichert: 'Medizin gespeichert', medGeloescht: 'Medizin gelöscht',
        erinnerungGesendet: 'Navia erinnert Mama jetzt', nichtVerbunden: 'Navia ist gerade nicht verbunden',
        einrichtenKlein: 'Einrichten', einrichtenTitel: 'So wird Navia ganz ihre',
        nameTitel: 'Name', nameFeld: 'Wie Mama ihren Companion nennt',
        stimmeTitel: 'Stimme', stimmen: { warm: ['Warm & ruhig', 'Nele · Everly'], froh: ['Fröhlich', 'Marlene · Aoife'], tief: ['Tief & gelassen', 'David · Rupert'] },
        anhoeren: 'Anhören', laeuft: 'Läuft…', gewaehlt: 'Gewählt', browserStimme: 'Gradium ist nicht verbunden, das ist die Browser-Stimme.',
        kontaktTitel: 'Notfallkontakt', kontaktName: 'Name', kontaktTelefon: 'Handynummer', kontaktHinweis: 'Nach einem Sturz ruft Navia diese Nummer an und schickt eine SMS. Leer lassen = deine Nummer.',
        gespeichert: 'Gespeichert', service: 'Service und Hilfe', serviceText: 'Gerätestatus, WLAN-Test, Testton, Anleitung',
        zurueck: 'Zurück', serviceTitel: 'Service', partner: 'Verbundene Partner',
        sOnline: 'Navia ist online', sNichtVerbunden: 'Navia ist nicht verbunden', sOffline: 'Navia hat kein Internet', sSeit: (t) => `Server läuft seit ${t}`,
        wlan: 'WLAN prüfen', wlanText: 'Testet die Leitung von Navia ins Internet', wlanGut: (ms) => `Internet erreichbar in ${ms} ms`, wlanWeg: 'Kein Internet. Notfälle erkennt Navia trotzdem auf dem Gerät.',
        modell: 'Notfall-Check auf dem Gerät', modellAn: 'Trainiertes Modell läuft lokal (distil labs)', modellAus: 'Modell nicht geladen, Stichwortliste aktiv',
        version: 'Software', versionText: (v) => `Version ${v}`,
        testton: 'Testton', testtonText: 'Navia sagt einen kurzen Satz', testtonGesendet: 'Hör hin: Navia spricht',
        anleitung: 'Anleitung für Mama', anleitungText: 'So funktioniert Navia, Schritt für Schritt',
        verbunden: 'verbunden', nichtEingerichtet: 'nicht eingerichtet',
        nachrichtTitel: 'Nachricht an Mama', nachrichtText: 'Navia liest sie bei Mama vor, mit Navias Stimme. Gespeichert wird nichts.', nachrichtFeld: 'Deine Nachricht',
        nachrichtVorschlaege: ['Ich denk an dich.', 'Ich ruf dich heute um 19 Uhr an.', 'Paul lässt grüßen, er hat heute ein Tor geschossen!'],
        senden: 'An Navia senden', gesendet: 'Navia liest es Mama jetzt vor',
        schliessen: 'Schließen',
        karten: [
          { id: 'zuhoeren', titel: 'Zuhören und Fragen stellen', kurz: 'So redet Navia mit Mama', text: ['Mama drückt den Knopf und redet. Gradium macht aus ihrer Stimme Text, auf Servern in der EU.', 'Gemini antwortet herzlich. Es kennt, was du unter „Wer Mama ist“ einträgst: Erinnerungen, Hobbys, Themen.', 'Navia fragt nach bei dem, was Mama liebt. Nie bei dem, was unter „Nie ansprechen“ steht.', 'Nichts wird aufgenommen. Du siehst nur, dass geredet wurde.'], knopf: 'Themen bearbeiten', ziel: 'einrichten' },
          { id: 'medizin', titel: 'Medizin-Erinnerung', kurz: 'Pünktlich, dann noch einmal', text: ['Zu jeder Uhrzeit fragt Navia: „Hast du sie schon genommen?“', 'Sagt Mama „später“, fragt Navia nach 30 Minuten noch einmal.', 'Kommt nach 60 Minuten keine Antwort, bekommst du eine Nachricht.', 'Sagt sie „hab ich genommen“, wird es hier grün.'], knopf: 'Medizin öffnen', ziel: 'medizin' },
          { id: 'sturz', titel: 'Hilfe bei Stürzen', kurz: 'Auch ohne Internet', text: ['Jeder Satz wird von einem kleinen Modell auf dem Gerät selbst geprüft. Das klappt auch, wenn das WLAN weg ist.', 'In unserem Test mit 144 Sätzen, die es nie gesehen hatte, erkannte es 35 von 36 Notfällen, ohne Fehlalarm.', 'Navia ruft deinen Notfallkontakt an und schickt eine SMS. Ohne Internet, sobald die Leitung wieder da ist.', 'Deine App wird rot, mit einem großen Knopf „Mama anrufen“.'], knopf: 'Notfallkontakt festlegen', ziel: 'einrichten' },
          { id: 'familie', titel: 'Familie informiert', kurz: 'Labels, nie Worte', text: ['Du siehst: geredet, Medizin genommen, Notfall. Mit Uhrzeit.', 'Was Mama sagt, siehst du nie. Das bleibt ihr.', 'Jeden Tag gibt es eine Idee für deinen nächsten Anruf, aus ihrem Profil.', 'Du willst etwas sagen? Schick eine Nachricht, Navia liest sie vor.'], knopf: 'Nachricht schicken', ziel: 'nachricht' },
        ],
        tutorials: [
          { id: 'start', titel: 'Navia einrichten', schritte: ['Stell Navia dorthin, wo Mama ihren Tag verbringt, zum Beispiel ins Wohnzimmer.', 'Einstecken. Der Ring leuchtet warm, wenn Navia bereit ist.', 'Hier mit deiner Handynummer und dem Code aus der SMS anmelden.', '„Wer Mama ist“ und die Medizin-Zeiten ausfüllen.', 'Mama drückt einmal den Knopf und sagt Hallo.'] },
          { id: 'medizin', titel: 'Medizin eintragen', schritte: ['Unten auf Medizin tippen.', '„Medizin hinzufügen“, Name und Uhrzeit eintragen.', 'Speichern. Ab heute erinnert Navia Mama zu dieser Zeit.', 'Mit „Jetzt erinnern“ kannst du es gleich ausprobieren.'] },
          { id: 'stimme', titel: 'Navias Stimme wählen', schritte: ['Einrichten öffnen.', 'Bei jeder Stimme auf „Anhören“ tippen.', 'Die Stimme wählen, die Mama am besten gefällt, und speichern.', 'Ab dem nächsten Satz spricht Navia mit dieser Stimme.'] },
        ],
        handbuch: { titel: 'Anleitung für Mama', schritte: ['Oben auf den Knopf drücken und einfach reden. Loslassen, wenn du fertig bist.', 'Navia antwortet in der Sprache, in der du sprichst.', 'Erinnert Navia an deine Medizin, sag „hab ich genommen“ oder „später“.', 'Wenn etwas passiert, sag „Hilfe, ich bin gestürzt.“ Navia ruft sofort deine Familie an.', 'Der Ring zeigt, wie es Navia geht: warm wenn bereit, grün wenn alles gut ist, gelb bei Medizin, rot im Notfall.'] },
      },
      wort: { gut: ['ALLES', 'GUT'], still: ['NOCH', 'STILL'], tablette: ['MEDIZIN', 'OFFEN'], notfall: ['HILFE', 'JETZT'] },
      aktualisiert: (t) => `Aktualisiert von Navia um ${t}`, zuletztVerbunden: (t) => `Letzte Nachricht von Navia um ${t}`,
      tablettePille: 'Medizin',
      titel: { gut: ['Mama geht es heute ', 'gut', '.'], still: ['Heute noch nichts von ', 'Mama', ' gehört.'], tablette: ['Mamas Tablette ist ', 'noch offen', '.'], notfall: ['Mama ', 'braucht Hilfe', '.'] },
      loginTitel: ['Gute Gesellschaft, ', 'nur ein Wort', ' entfernt.'],
      loginUnter: 'Alte Erinnerungen teilen. Einfach sprechen.',
      losGehts: "Los geht's", schonKonto: 'Ich habe schon ein Konto',
      verbinden: { unter: 'Mamas Navia ist in der Nähe', knopf: 'Verbinden', laeuft: 'Verbinde', fertig: 'Fertig', fertigText: 'Verbunden. Navia hält dich jetzt auf dem Laufenden.', spaeter: 'Nicht jetzt', schliessen: 'Schließen' },
      kapseln: [
        [{ text: 'Geschichten von früher' }, { bild: 'kamera' }, { text: 'Jeden Morgen die Nachrichten', hell: true }, { bild: 'zeitung' }, { text: 'Plausch beim Kaffee' }],
        [{ text: 'Erinnerung an Medikamente' }, { bild: 'blume' }, { text: 'Hilfe im Notfall', hell: true }, { bild: 'tasse' }, { text: 'Nach dem Wetter fragen' }],
        [{ text: 'Kein Bildschirm, nur Stimme', hell: true }, { bild: 'radio' }, { text: 'Familie bleibt nah' }, { bild: 'herz' }, { text: 'Über den Garten reden' }],
      ],
      geredetUm: (t) => `Geredet ${t}`, tabletteUm: (t) => `Tablette ${t}`, tabletteOffenChip: 'Tablette offen', keinAlarm: 'Kein Alarm', alarmChip: 'Notfall',
      noch: 'noch nicht', checks: 'erledigt', checkTitel: 'Tages-Check',
      checkSatz: (n) => n === 3 ? 'Geredet, Medizin genommen, kein Alarm. Ein ruhiger Tag.' : n === 0 ? 'Navia hat heute noch nichts von ihr gehört.' : `${n} von 3 bisher erledigt.`,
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
        geredet: 'Mit Navia geredet', tablette_genommen: 'Medizin genommen', erinnerung: 'Navia hat erinnert',
        nachfrage: 'Navia hat nachgefragt', tablette_offen: 'Medizin nach 60 Min. noch offen', notfall: 'Notfall erkannt',
        anna_angerufen: 'Navia hat dich angerufen', anna_sms: 'Navia hat dir geschrieben', notfall_erledigt: 'Alarm beendet', nachricht: 'Navia hat deine Nachricht vorgelesen',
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
