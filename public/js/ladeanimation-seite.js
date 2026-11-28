// Vorschau der Ladeanimation. Antippen = noch einmal.
// Für den Video-Export: ?t=0.5 zeigt genau einen Zeitpunkt (0 bis 1).
import { zeichne, spiele } from '/js/schmetterling.js';

const svg = document.getElementById('falter');
const t = new URLSearchParams(location.search).get('t');

if (t !== null) {
  const stelle = zeichne(svg);
  window.stelle = stelle; // für den Export Bild für Bild
  stelle(Number(t));
} else {
  const nochmal = () => { svg.replaceChildren(); spiele(svg); };
  nochmal();
  document.body.addEventListener('click', nochmal);
}
