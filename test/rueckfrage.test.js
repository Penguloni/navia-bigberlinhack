// Tests für die zweite Sicherung gegen Fehlalarme.
// Bevor Navia die Familie alarmiert, fragt Navia einmal nach ("Do you need help?").
// antwortAufRueckfrage entscheidet, was die Antwort bedeutet:
//   'nein' = Entwarnung, kein Alarm
//   'ja'   = Alarm an die Familie
//   null   = unklar (dann zählt das Schweigen: nach 15 Sekunden gibt es Alarm)
// Start: npm test

const test = require('node:test');
const assert = require('node:assert');
const { antwortAufRueckfrage } = require('../lib/sprache.js');

// Antworten, die den Alarm abbrechen
const neinAntworten = [
  'Nein, alles gut.',
  "No, I'm fine.",
  "Mir geht's gut",
  'false alarm',
  'nothing happened',
];

// Antworten, die den Alarm auslösen
const jaAntworten = [
  'Ja, bitte.',
  'Yes, please.',
  'Help!',
  'It hurts',
  'Ich komm nicht hoch',
  "I'm not okay",
  'Mir geht es nicht gut',
  // Sagt "Nein", bittet aber um einen Anruf: Navia ruft an
  'Nein, ruf bitte Anna an',
];

// Antworten, aus denen Navia nichts ablesen kann
const unklareAntworten = ['', 'Hmm', 'Was?', 'The weather is nice'];

test('Entwarnung: "nein" bricht den Alarm ab', () => {
  for (const satz of neinAntworten) {
    assert.strictEqual(antwortAufRueckfrage(satz), 'nein', `Satz: "${satz}"`);
  }
});

test('Hilfe: "ja" löst den Alarm aus', () => {
  for (const satz of jaAntworten) {
    assert.strictEqual(antwortAufRueckfrage(satz), 'ja', `Satz: "${satz}"`);
  }
});

test('Unklar: null, dann entscheidet das Schweigen', () => {
  for (const satz of unklareAntworten) {
    assert.strictEqual(antwortAufRueckfrage(satz), null, `Satz: "${satz}"`);
  }
});
