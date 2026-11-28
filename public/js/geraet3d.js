// Navia auf der Bühne in 3D, leicht von der Seite gesehen (statt flach von oben).
// Wir nutzen dasselbe Modell wie in Annas App (navia3d.js), nur als Abendszene.
// Klappt WebGL nicht, bleibt einfach die alte Draufsicht stehen.
// Bedienung bleibt gleich: Der Knopf (#knopf) liegt unsichtbar über dem Gerät, Tippen startet das Gespräch.

import { erstelleAusstellung } from '/js/navia3d.js';

// Gerätezustand (body[data-zustand]) -> Lichtfarbe im 3D-Modell
const LICHT_FUER = {
  ruhe: 'still',
  hoert: 'aktiv',
  denkt: 'denkt',
  spricht: 'spricht',
  alarm: 'notfall',
};

function starte() {
  const buehne = document.getElementById('buehne3d');
  const zylinder = document.getElementById('zylinder');
  if (!buehne || !zylinder) return;

  // Schritt 1: WebGL vorhanden? Sonst Draufsicht behalten
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return;

  // Schritt 2: Modell bauen (Farbe Abendpflaume, Kamera tief für die Seitenansicht)
  let ausstellung;
  try {
    ausstellung = erstelleAusstellung(buehne, {
      farbe: '#4B2A42',
      status: LICHT_FUER[document.body.dataset.zustand] || 'still',
      dunkel: true,
      ziehen: false, // Tippen heißt hier "Sprechen", nicht "Drehen"
      drehen: 0.0012, // ganz langsam, damit es lebendig wirkt, aber nicht ablenkt
      blick: { hoehe: 1.95, abstand: 4.7, ziel: 0.74 },
    });
  } catch (fehler) {
    console.warn('3D-Ansicht nicht möglich, bleibe bei der Draufsicht:', fehler);
    return;
  }
  zylinder.classList.add('mit-3d');

  // Schritt 3: Licht folgt dem Zustand des Geräts
  new MutationObserver(() => {
    ausstellung.setzeStatus(LICHT_FUER[document.body.dataset.zustand] || 'still');
  }).observe(document.body, { attributes: true, attributeFilter: ['data-zustand'] });

  // Schritt 4: Beim Antippen federt der Knopf im Modell kurz ein
  document.getElementById('knopf').addEventListener('pointerdown', () => ausstellung.drueck());
  window.addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat) ausstellung.drueck(); });
}

starte();
