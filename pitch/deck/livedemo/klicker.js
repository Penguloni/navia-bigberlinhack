// Klicker im Pitch: Pfeiltasten und Bild runter/hoch aus Gerät und App gehen an das Deck.
// Nachrichten wandern Seite für Seite nach oben, bis sie beim Deck ankommen.
document.addEventListener('keydown', function (e) {
  if (window.parent === window || e.target.tagName === 'INPUT') return;
  var richtung = { PageDown: 'weiter', ArrowRight: 'weiter', PageUp: 'zurueck', ArrowLeft: 'zurueck' }[e.key];
  if (!richtung) return;
  e.preventDefault();
  window.parent.postMessage({ navia: richtung }, '*');
});
// Nachrichten der eingebetteten Seiten weiterreichen (nur in der geteilten Ansicht, nicht im Deck)
if (window.parent !== window && !document.getElementById('buehne')) {
  window.addEventListener('message', function (e) {
    if (e.source !== window && e.data && e.data.navia) window.parent.postMessage({ navia: e.data.navia }, '*');
  });
}
