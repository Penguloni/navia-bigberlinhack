// Sprache: Navia antwortet in der Sprache, in der man mit ihr redet (Deutsch oder Englisch).
// Hier stehen auch alle festen Sätze, die ohne Internet funktionieren.

// Einfache Wortzählung: welche Sprache hat mehr typische Wörter?
const DEUTSCH = ['ich', 'und', 'nicht', 'der', 'die', 'das', 'ist', 'mir', 'mich', 'bin', 'hab', 'habe', 'schon', 'noch', 'ja', 'nein', 'bitte', 'wie', 'was', 'auf', 'mit', 'ein', 'eine', 'heute', 'gerade', 'komm', 'kann', 'meine', 'mein', 'genommen', 'später', 'hilfe', 'erzähl', 'wird', 'es', 'du', 'dir',
  // kurze Sätze und Grüße: "Hallo" allein soll schon als Deutsch zählen
  'hallo', 'danke', 'guten', 'morgen', 'tag', 'abend', 'nacht', 'tschüss', 'servus', 'moin', 'gut', 'sehr', 'aber', 'auch', 'wir', 'sie', 'er', 'wer', 'wo', 'warum', 'wann',
  'den', 'dem', 'zu', 'von', 'für', 'nur', 'mal', 'doch', 'jetzt', 'gleich', 'sag', 'sagen', 'redest', 'sprichst', 'sprich', 'deutsch', 'wetter', 'neues', 'gibt', 'geht', 'gehts', 'schön', 'lieb', 'genau', 'stimmt', 'na', 'ach', 'oder', 'kannst', 'hast', 'bist'];
const ENGLISCH = ['i', "i'm", "i've", 'the', 'and', 'not', 'my', 'is', 'you', 'have', 'yes', 'no', 'please', 'what', 'how', 'it', 'a', 'me', 'can', 'later', 'taken', 'took', 'help', 'tell', 'about', 'today', 'fell', 'been', 'will', 'up', "can't", "don't", 'now',
  'hello', 'hi', 'hey', 'thanks', 'thank', 'good', 'morning', 'evening', 'night', 'bye', 'are', 'do', 'does', "what's", 'where', 'why', 'when', 'we', 'they', 'he', 'she', 'to', 'for', 'of', 'with',
  'just', 'very', 'but', 'also', 'speak', 'english', 'weather', 'news', 'there', 'this', 'that', 'was', 'were', 'would', 'could', "it's", 'right', 'sure', 'your'];

// Ergebnis: Sprache und ob die Erkennung eindeutig war (sonst gilt die bisherige Gesprächssprache)
function erkenneGenau(text, standard = 'en') {
  const woerter = String(text).toLowerCase().replace(/[^\p{L}'\s]/gu, ' ').split(/\s+/).filter(Boolean);
  let de = 0;
  let en = 0;
  for (const w of woerter) {
    if (DEUTSCH.includes(w)) de++;
    if (ENGLISCH.includes(w)) en++;
  }
  if (/[äöüß]/i.test(text)) de += 2;
  if (de === en) return { sprache: standard, sicher: false };
  return { sprache: de > en ? 'de' : 'en', sicher: true };
}

function erkenne(text, standard = 'en') {
  return erkenneGenau(text, standard).sprache;
}

// Feste Sätze in beiden Sprachen. p = Platzhalter (Namen, Medikament)
const SAETZE = {
  // Kurz sagen, während Navia im Netz nachschaut (Tavily), damit keine lange Stille entsteht
  // Mehrere Fassungen: Navia soll nicht jedes Mal denselben Satz sagen (eine wird zufällig gewählt)
  moment: {
    de: () => ['Moment, ich schau kurz nach.', 'Ich such das gerade raus, einen Augenblick.', 'Warte kurz, ich schau mal nach.', 'Gute Frage, ich sehe gleich nach.'],
    en: () => ["I'm looking it up right now, just a second.", 'Let me check that for you, one moment.', 'Give me a second, I\'ll look that up.', "Good question, I'm checking now."],
  },
  // Zweite Sicherung: vor dem Alarm einmal nachfragen. "Ja" heißt immer: anrufen.
  rueckfrage: {
    de: (p) => `${p.senior}, brauchst du Hilfe? Soll ich ${p.familie} anrufen?`,
    en: (p) => `${p.senior}, do you need help? Should I call ${p.familie}?`,
  },
  rueckfrageNochmal: {
    de: (p) => `${p.senior}, sag einfach ja oder nein. Soll ich ${p.familie} anrufen?`,
    en: (p) => `${p.senior}, just say yes or no. Should I call ${p.familie}?`,
  },
  entwarnung: {
    de: () => 'Gut, dann rufe ich niemanden an. Ich bin da, wenn du mich brauchst.',
    en: () => "Okay, then I won't call anyone. I'm here if you need me.",
  },
  notfallAnruf: {
    de: (p) => `${p.senior}, ich rufe jetzt ${p.familie} an. Bleib ruhig, ich bin bei dir. Kannst du mir sagen, wo es weh tut?`,
    en: (p) => `${p.senior}, I'm calling ${p.familie} now. Stay calm, I'm here with you. Can you tell me where it hurts?`,
  },
  notfallVersuch: {
    de: (p) => `${p.senior}, ich versuche gerade, ${p.familie} zu erreichen. Bleib ruhig, ich bin bei dir. Wenn du kannst, drück den roten Knopf an deinem Hausnotruf.`,
    en: (p) => `${p.senior}, I'm trying to reach ${p.familie} right now. Stay calm, I'm here with you. If you can, press the red button on your alarm.`,
  },
  notfallOffline: {
    de: (p) => `${p.senior}, ich habe verstanden, dass du Hilfe brauchst. Das Internet ist gerade weg. Sobald es zurück ist, rufe ich ${p.familie} an. Wenn du kannst, drück den roten Knopf an deinem Hausnotruf.`,
    en: (p) => `${p.senior}, I understand you need help. The internet is down right now. As soon as it's back, I'll call ${p.familie}. If you can, press the red button on your alarm.`,
  },
  genommen: {
    de: (p) => `Prima, ${p.senior}. Ich habe es für ${p.familie} abgehakt.`,
    en: (p) => `Well done, ${p.senior}. I've ticked it off for ${p.familie}.`,
  },
  nochNicht: {
    de: () => 'In Ordnung. Hast du sie vergessen, oder hält dich etwas ab? Wenn du kannst, nimm sie jetzt. Ich frage in einer halben Stunde noch einmal.',
    en: () => 'Okay. Did it slip your mind, or is something keeping you? If you can, take it now. I\'ll ask again in half an hour.',
  },
  erinnerung: {
    de: (p) => `${p.senior}, es ist Zeit für deine ${p.medikamentDe}. Hast du sie schon genommen?`,
    en: (p) => `${p.senior}, it's time for your ${p.medikamentEn}. Have you taken it yet?`,
  },
  nachfrage: {
    de: (p) => `${p.senior}, ich frage nochmal nach deiner ${p.medikamentDe}. Hast du sie inzwischen genommen?`,
    en: (p) => `${p.senior}, just checking again on your ${p.medikamentEn}. Have you taken it now?`,
  },
  offlinePlaudern: {
    de: (p) => `Mein Internet ist gerade weg, ${p.senior}, aber ich höre dir weiter zu. Erzähl ruhig weiter.`,
    en: (p) => `My internet is down right now, ${p.senior}, but I'm still listening. Go on.`,
  },
  fehler: {
    de: (p) => [`Entschuldige, ${p.senior}, ich hatte gerade einen Aussetzer. Sagst du es bitte nochmal?`, 'Das ist mir gerade durchgerutscht. Erzählst du es mir nochmal?', 'Ich hab dich nicht ganz mitbekommen. Magst du es nochmal sagen, vielleicht etwas näher an mir?'],
    en: (p) => [`Sorry, ${p.senior}, I missed that. Could you say it again?`, 'That slipped past me. Could you tell me once more?', "I didn't quite catch you. Would you say it again, maybe a little closer to me?"],
  },
  hallo: {
    de: (p) => `Hallo ${p.senior}, ich bin ${p.navia}. Drück auf den Knopf und sprich mit mir.`,
    en: (p) => `Hello ${p.senior}, I'm ${p.navia}. Press the button and talk to me.`,
  },
  anrufAnsage: {
    de: (p) => `Hier ist Navia. ${p.senior} braucht vielleicht Hilfe. Sie hat gerade gesagt, dass es ihr nicht gut geht. Bitte ruf sie sofort an.`,
    en: (p) => `This is Navia. ${p.senior} may need help. She just told me she is not okay. Please call her right away.`,
  },
  notfallSms: {
    de: (p) => `${p.senior}, ich habe ${p.familie} gerade geschrieben, dass du Hilfe brauchst. Bleib ruhig, ich bin bei dir. Kannst du mir sagen, was passiert ist?`,
    en: (p) => `${p.senior}, I've just sent ${p.familie} a message that you need help. Stay calm, I'm here with you. Can you tell me what happened?`,
  },
  kein112: {
    de: () => 'Die 112 kann ich nicht selbst wählen. Wenn du kannst, ruf sie bitte selbst an.',
    en: () => 'I can\'t dial 112 myself. If you can, please call 112 yourself.',
  },
  rueckrufOk: {
    de: (p) => `In Ordnung. Ich habe ${p.familie} Bescheid gegeben, dass du gern mit ihr sprechen möchtest. Sie meldet sich bestimmt bald.`,
    en: (p) => `Okay. I've let ${p.familie} know you'd like to talk to her. She'll get back to you soon.`,
  },
  rueckrufFehler: {
    de: (p) => `Ich konnte ${p.familie} gerade nicht erreichen. Ruf sie am besten selbst an, ihre Nummer steht in deinem Telefonbuch.`,
    en: (p) => `I couldn't reach ${p.familie} just now. Best call her yourself, her number is in your address book.`,
  },
  smsRueckruf: {
    de: (p) => `Navia: ${p.senior} möchte gern mit dir sprechen. Bitte ruf sie an, wenn du kannst.`,
    en: (p) => `Navia: ${p.senior} would like to talk to you. Please give her a call when you can.`,
  },
  anrufRueckruf: {
    de: (p) => `Hier ist Navia. ${p.senior} möchte gern mit dir sprechen. Bitte ruf sie an, wenn du kannst.`,
    en: (p) => `This is Navia. ${p.senior} would like to talk to you. Please give her a call when you can.`,
  },
  smsNotfall: {
    de: (p) => `Navia: ${p.senior} braucht vielleicht Hilfe. Navia hat gerade einen Notfall erkannt. Bitte ruf sie sofort an.`,
    en: (p) => `Navia: ${p.senior} may need help. Navia just detected an emergency. Please call her right away.`,
  },
  smsTablette: {
    de: (p) => `Navia: ${p.senior} hat ihre ${p.medikamentDe} heute noch nicht bestätigt.`,
    en: (p) => `Navia: ${p.senior} has not confirmed her ${p.medikamentEn} today.`,
  },
};

// Ersatz-Antworten, wenn Gemini gerade nicht erreichbar ist (kein Schlüssel, kein Netz am Event).
// Sie kommen aus dem Familienprofil, nie aus erfundenen Nachrichten. In der Demo steht dann "Ersatz" statt "Gemini".
const ERSATZ = [
  {
    muster: /olymp|1972|münchen|munich|hostess/i,
    de: (p) => `Ach, ${p.senior}, du warst 1972 Hostess bei den Olympischen Spielen in München! Wie war das damals, hast du berühmte Sportler getroffen?`,
    en: (p) => `Oh ${p.senior}, you were a hostess at the 1972 Olympics in Munich! What was it like back then? Did you meet any famous athletes?`,
  },
  {
    muster: /garten|tomate|rose|garden|tomato/i,
    de: (p) => `Deine Tomaten und Rosen, ${p.senior}! Was blüht denn gerade bei dir im Garten?`,
    en: (p) => `Your tomatoes and roses, ${p.senior}! What is growing in your garden at the moment?`,
  },
  {
    muster: /paul|fußball|fussball|football|soccer|tor\b|goal/i,
    de: (p) => `Wie schön! Erzähl mal, wie hat Paul gespielt? Das erzähle ich ${p.familie} gern, wenn du magst.`,
    en: (p) => `How lovely! Tell me, how did Paul play? I can tell ${p.familie} if you like.`,
  },
  {
    muster: /neu|news|nachricht|heute in|wetter|weather|berlin/i,
    de: (p) => `Die Nachrichten kann ich gerade nicht abrufen, ${p.senior}. Ich schaue gleich nochmal nach. Was hast du heute schon erlebt?`,
    en: (p) => `I can't reach today's news right now, ${p.senior}. I'll check again in a moment. What have you been up to today?`,
  },
];

function ersatzAntwort(text, sprache, platzhalter) {
  const treffer = ERSATZ.find((e) => e.muster.test(text));
  if (!treffer) return null;
  return (treffer[sprache] || treffer.en)(platzhalter);
}

// Ein Satz: hat er mehrere Fassungen, wird eine zufällig gewählt (aber nie zweimal hintereinander dieselbe)
const zuletzt = new Map();
function satz(name, sprache, platzhalter) {
  const fassungen = alleFassungen(name, sprache, platzhalter);
  if (fassungen.length === 1) return fassungen[0];
  const vorher = zuletzt.get(name + sprache);
  const auswahl = fassungen.filter((f) => f !== vorher);
  const gewaehlt = auswahl[Math.floor(Math.random() * auswahl.length)];
  zuletzt.set(name + sprache, gewaehlt);
  return gewaehlt;
}
// Alle Fassungen eines Satzes (für den Ton-Vorrat: jede Fassung soll sofort abspielbar sein)
function alleFassungen(name, sprache, platzhalter) {
  const eintrag = SAETZE[name];
  const ergebnis = (eintrag[sprache] || eintrag.en)(platzhalter);
  return Array.isArray(ergebnis) ? ergebnis : [ergebnis];
}

// Bittet Ingrid Navia, jemanden zu rufen? (Das Sicherheitsmodell erkennt Notfälle, aber keine Aufträge.)
//   'notfall'  : "Call the emergency number", "Ruf Hilfe"  -> wie ein Notfall: Alarm in der App, Anna anrufen/schreiben
//   'rueckruf' : "Can you call Anna?", "Sag meiner Tochter Bescheid" -> Anna bekommt die Bitte, zurückzurufen
// Nur Bitten zählen ("can you", "please", Befehlsform), nicht Erzählungen ("Anna called me yesterday").
const RF_NICHT_ANRUFEN_FRUEH = /\b(nicht an(rufen)?|niemanden|kein(en)? anruf|nicht benachrichtigen|nicht bescheid|don'?t (call|ring|phone|text|tell|contact|alert)|do not (call|ring|phone|text|tell|contact|alert)|no need to (call|tell)|never call)\b/i;
const BITTE_EN = /\b(can|could|would|will)\s+you\b|\bplease\b|(^|[,.!?]\s*)(navia,?\s*)?(call|ring|phone|text|message|tell|ask|get|alert|contact|notify)\b|\bi want you to\b|\bi need you to\b/i;
const BITTE_DE = /\b(kannst|könntest|würdest)\s+du\b|\bbitte\b|^\s*(navia,?\s*)?(ruf|rufe|schreib|schreibe|sag|gib|hol|verständig|benachrichtig|alarmier)\w*\b/i;
const HILFE_ZIEL = /(emergency|\bhelp\b|ambulance|112|911|999|police|doctor|someone|somebody|notfall|notruf|hilfe|krankenwagen|rettung|arzt|polizei|jemand)/i;
const FAMILIE = '(anna|my daughter|daughter|my family|family|my son|my grandson|grandson|meine tochter|tochter|meine familie|familie|meinen sohn|sohn|meinen enkel|enkel)';
const RUF_VERB = /\b(call|ring|phone|text|message|contact|reach|alert|notify)\b|\bget (help|someone|somebody|a doctor|an ambulance)\b|\b(ruf\w*|anruf\w*|schreib\w*|bescheid|verständig\w*|benachrichtig\w*|alarmier\w*|hol\w*)\b/i;
const SAG_ANRUFEN = new RegExp(`\\b(tell|ask)\\s+${FAMILIE}\\b.{0,20}\\b(call|ring|phone)\\b|\\bsag\\w*\\s+(\\w+\\s+)?${FAMILIE}\\b.{0,20}\\b(bescheid|anrufen|melden)`, 'i');
const FAMILIE_ZIEL = new RegExp(`\\b${FAMILIE}\\b`, 'i');
function hilfeWunsch(text) {
  const t = String(text || '');
  // "Bitte ruf Anna nicht an", "Don't call anyone": das ist kein Auftrag, jemanden zu benachrichtigen
  if (RF_NICHT_ANRUFEN_FRUEH.test(t)) return null;
  if (!(BITTE_EN.test(t) || BITTE_DE.test(t))) return null;
  if (SAG_ANRUFEN.test(t)) return 'rueckruf';
  if (!RUF_VERB.test(t)) return null;
  if (HILFE_ZIEL.test(t) || /notfallnummer|notfallkontakt|emergency (number|contact)/i.test(t)) return /112|911|999|ambulance|krankenwagen|rettung/i.test(t) ? 'notfall112' : 'notfall';
  if (FAMILIE_ZIEL.test(t)) return 'rueckruf';
  return null;
}

// Antwort auf die Rückfrage "Soll ich Anna anrufen?": 'ja', 'nein' oder null (unklar)
const RF_NEIN = /\b(nein|nee|nö|ne|nicht nötig|nicht anrufen|niemanden|alles (gut|okay|ok|in ordnung|klar)|mir geht'?s gut|mir geht es gut|geht schon|nichts passiert|kein notfall|falscher alarm|war nur|no|nope|not necessary|don'?t call|do not call|i'?m (fine|ok|okay|alright|all right|good)|all good|everything'?s (fine|ok|okay|good)|everything is (fine|ok|okay|good)|nothing happened|false alarm|it was (just|only))\b/i;
const RF_JA = /\b(ja|jaa|jo|bitte|hilfe|anrufen|ruf \w*\s?an|schnell|ich kann nicht|komm nicht hoch|tut (so )?weh|verletzt|blute|yes|yeah|yep|please|help|call (her|anna|someone|somebody)|i can'?t|it hurts|i'?m hurt|hurry)\b/i;
const RF_NICHT_GUT = /\b(not|nicht)\s+(so\s+)?(fine|ok|okay|alright|good|gut)\b/i;
// Ausdrücklich NICHT anrufen ("Nein, nicht anrufen", "Don't call Anna"): das gilt, auch wenn "anrufen" darin vorkommt
const RF_NICHT_ANRUFEN = /\b(nicht anrufen|niemanden anrufen|ruf (sie |anna |niemanden )?nicht an|kein(en)? anruf|don'?t call|do not call|no need to call|no call)\b/i;
function antwortAufRueckfrage(text) {
  const t = String(text || '');
  if (RF_NICHT_ANRUFEN.test(t) && !/\b(hilfe|help|hurts|weh|blute|bleeding)\b/i.test(t)) return 'nein';
  if (RF_NICHT_GUT.test(t)) return 'ja';
  const ja = RF_JA.test(t), nein = RF_NEIN.test(t);
  if (ja && !nein) return 'ja';
  if (nein && !ja) return 'nein';
  // Beides ("Nein, ruf bitte an"): wer um Hilfe oder einen Anruf bittet, bekommt ihn
  if (ja && nein) return /(ruf|anruf|call|help|hilfe|hurt|weh)/i.test(t) ? 'ja' : 'nein';
  return null;
}

// Symptome ohne ausdrücklichen Hilferuf ("Mir ist schwindlig und ich sehe doppelt", "My arm is numb").
// Das Modell hört darin manchmal nur Plaudern. Dann fragt Navia lieber einmal nach (zweite Sicherung).
const SYMPTOM = new RegExp([
  // Deutsch
  'schwindlig', 'schwindelig', 'mir ist (so )?schwindel', 'sehe doppelt', 'doppelbilder', 'mein (arm|bein|gesicht) ist taub', 'kann (meinen arm|mein bein|nicht mehr richtig) (bewegen|sprechen)',
  'gesicht hängt', 'mundwinkel hängt', 'brustschmerz\\w*', 'druck auf der brust', 'brust tut (so )?weh', 'kriege? keine luft', 'bekomme keine luft', 'atemnot',
  'ich blute', 'blutet', 'ohnmächtig', 'bewusstlos', 'schwarz vor (den )?augen', 'starke schmerzen', 'furchtbare schmerzen', 'muss mich (ständig )?übergeben', 'erbreche',
  'zusammengebrochen', 'ich bin (gestürzt|hingefallen)',
  // Englisch
  'dizzy', 'double vision', 'seeing double', 'my (arm|leg|face) is numb', 'numbness', 'can\'?t (move|feel) my', 'face (is )?drooping', 'chest pain', 'my chest (hurts|is tight)',
  'pressure in my chest', 'can\'?t breathe', 'short of breath', 'i\'?m bleeding', 'bleeding (a lot|badly|heavily)', 'faint(ed|ing)?', 'pass(ed|ing)? out', 'black(ed|ing)? out',
  'severe pain', 'terrible pain', 'keep (vomiting|throwing up)', 'i\'?ve been (vomiting|throwing up)', 'collapsed', 'i fell (down|over)', 'i\'?ve fallen',
].map((m) => `\\b${m}\\b`).join('|'), 'i');
function symptomVerdacht(text) {
  return SYMPTOM.test(String(text || ''));
}

module.exports = { ersatzAntwort, erkenne, erkenneGenau, satz, alleFassungen, hilfeWunsch, antwortAufRueckfrage, symptomVerdacht };
