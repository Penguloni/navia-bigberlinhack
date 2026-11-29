// Navias Schmetterling als Ladeanimation: die Blätter drehen sich einmal ganz im Kreis um die Mitte
// und fächern sich dabei im Uhrzeigersinn auf, bis sie als Schmetterling stehen bleiben.
// Vorlage ist das Video von Lean (material/ladeanimation-vorlage.mp4); hier flüssig mit 60 Bildern pro Sekunde.
// Die Blätter wurden aus dem letzten Bild des Videos nachgezeichnet. Mitte des Schmetterlings = (100, 100).

const BLAETTER = [
  { winkel: 30.0, d: 'M147.1 18.3C147.7 18.4 148.2 19.6 148.4 20.4C148.6 21.1 148.5 22.1 148.5 22.9C148.5 23.7 148.4 24.6 148.3 25.4C148.3 26.3 148.2 27.1 148.2 28.0C148.1 28.8 148.0 29.7 147.9 30.5C147.8 31.3 147.7 32.2 147.6 33.0C147.5 33.9 147.4 34.7 147.2 35.5C147.1 36.4 147.0 37.2 146.8 38.0C146.7 38.9 146.5 39.7 146.3 40.5C146.2 41.4 146.0 42.2 145.8 43.0C145.5 43.8 145.3 44.6 145.1 45.5C144.9 46.3 144.6 47.1 144.4 47.9C144.1 48.7 143.8 49.5 143.5 50.3C143.2 51.1 142.9 51.8 142.6 52.6C142.2 53.4 141.9 54.2 141.5 54.9C141.1 55.7 140.8 56.5 140.3 57.2C139.9 57.9 139.5 58.7 139.0 59.4C138.6 60.1 138.1 60.8 137.6 61.4C137.1 62.1 136.5 62.8 136.0 63.4C135.4 64.0 134.8 64.6 134.2 65.2C133.6 65.8 133.0 66.4 132.4 67.0C131.8 67.6 131.1 68.1 130.5 68.7C129.8 69.2 129.2 69.8 128.6 70.3C127.9 70.9 127.3 71.4 126.6 72.0C126.0 72.5 125.3 73.1 124.7 73.6C124.0 74.2 123.4 74.7 122.7 75.3C122.1 75.8 121.5 76.4 120.8 76.9C120.2 77.5 119.6 78.0 118.9 78.6C118.3 79.2 117.7 79.7 117.0 80.3C116.4 80.9 115.8 81.5 115.2 82.0C114.6 82.6 114.0 83.2 113.4 83.8C112.8 84.4 112.2 85.0 111.6 85.6C111.0 86.2 110.4 86.9 109.9 87.5C109.3 88.1 108.7 88.8 108.2 89.4C107.7 90.1 107.2 90.8 106.6 91.4C106.0 92.0 105.5 92.9 104.8 93.1C104.1 93.3 103.0 93.2 102.6 92.7C102.2 92.3 102.2 91.1 102.2 90.3C102.2 89.4 102.4 88.6 102.5 87.7C102.6 86.9 102.8 86.1 102.9 85.2C103.1 84.4 103.3 83.6 103.5 82.8C103.7 81.9 103.9 81.1 104.2 80.3C104.4 79.5 104.7 78.7 104.9 77.9C105.2 77.1 105.5 76.3 105.8 75.5C106.1 74.7 106.5 73.9 106.8 73.2C107.1 72.4 107.5 71.6 107.9 70.9C108.2 70.1 108.6 69.3 109.0 68.6C109.4 67.9 109.8 67.1 110.2 66.4C110.7 65.6 111.1 64.9 111.5 64.2C112.0 63.5 112.4 62.8 112.9 62.1C113.4 61.4 113.9 60.7 114.4 60.0C114.8 59.3 115.3 58.6 115.8 57.9C116.3 57.2 116.8 56.5 117.3 55.9C117.9 55.2 118.4 54.5 118.9 53.8C119.4 53.2 119.9 52.5 120.4 51.8C121.0 51.2 121.5 50.5 122.0 49.8C122.5 49.2 123.1 48.5 123.6 47.9C124.1 47.2 124.7 46.6 125.2 45.9C125.8 45.3 126.3 44.6 126.8 43.9C127.4 43.3 127.9 42.6 128.4 42.0C129.0 41.3 129.5 40.7 130.1 40.0C130.6 39.4 131.1 38.7 131.7 38.1C132.2 37.4 132.7 36.7 133.3 36.1C133.8 35.4 134.3 34.8 134.8 34.1C135.4 33.4 135.9 32.8 136.4 32.1C136.9 31.4 137.4 30.7 137.9 30.1C138.4 29.4 138.9 28.7 139.4 28.0C139.9 27.3 140.4 26.6 140.9 25.9C141.4 25.2 141.8 24.5 142.3 23.8C142.8 23.1 143.2 22.4 143.6 21.7C144.1 21.0 144.4 20.1 145.0 19.5C145.6 19.0 146.6 18.1 147.1 18.3Z' },
  { winkel: 144.6, d: 'M104.8 106.3C105.2 106.1 105.8 106.1 106.3 106.2C106.8 106.3 107.2 106.7 107.6 107.0C108.0 107.3 108.4 107.6 108.8 107.9C109.2 108.3 109.6 108.6 110.0 108.8C110.4 109.1 110.9 109.4 111.3 109.7C111.7 110.0 112.1 110.3 112.6 110.5C113.0 110.8 113.4 111.1 113.9 111.3C114.3 111.6 114.7 111.9 115.2 112.1C115.6 112.4 116.0 112.7 116.5 112.9C116.9 113.2 117.3 113.4 117.8 113.7C118.2 114.0 118.7 114.2 119.1 114.5C119.5 114.8 120.0 115.0 120.4 115.3C120.8 115.6 121.2 115.8 121.7 116.1C122.1 116.4 122.5 116.7 122.9 117.0C123.4 117.3 123.8 117.6 124.2 117.9C124.6 118.2 125.0 118.5 125.4 118.8C125.8 119.1 126.2 119.4 126.6 119.7C127.0 120.1 127.4 120.4 127.7 120.7C128.1 121.1 128.5 121.4 128.8 121.8C129.2 122.2 129.5 122.6 129.8 122.9C130.2 123.3 130.5 123.7 130.8 124.1C131.1 124.5 131.4 125.0 131.7 125.4C131.9 125.8 132.2 126.3 132.4 126.7C132.7 127.2 132.9 127.6 133.1 128.1C133.3 128.5 133.5 129.0 133.7 129.5C133.8 130.0 134.0 130.5 134.1 130.9C134.3 131.4 134.4 131.9 134.5 132.4C134.6 132.9 134.7 133.4 134.8 133.9C134.9 134.4 134.9 134.9 135.0 135.4C135.0 135.9 135.1 136.5 135.1 137.0C135.1 137.5 135.1 138.0 135.1 138.5C135.1 139.0 135.1 139.5 135.1 140.0C135.1 140.5 135.0 141.0 135.0 141.5C135.0 142.0 134.9 142.5 134.9 143.1C134.8 143.6 134.8 144.1 134.7 144.6C134.6 145.1 134.6 145.6 134.4 146.1C134.2 146.5 134.0 147.1 133.6 147.3C133.2 147.5 132.6 147.6 132.2 147.4C131.8 147.3 131.4 146.8 131.1 146.4C130.8 146.0 130.6 145.5 130.4 145.1C130.1 144.6 129.9 144.2 129.6 143.8C129.4 143.3 129.1 142.9 128.8 142.5C128.5 142.1 128.2 141.6 127.9 141.2C127.6 140.8 127.3 140.4 127.0 140.0C126.6 139.6 126.3 139.3 126.0 138.9C125.6 138.5 125.3 138.1 124.9 137.8C124.5 137.4 124.2 137.1 123.8 136.7C123.4 136.4 123.1 136.0 122.7 135.7C122.3 135.3 121.9 135.0 121.5 134.7C121.1 134.4 120.8 134.0 120.4 133.7C120.0 133.4 119.6 133.1 119.2 132.8C118.8 132.5 118.3 132.2 117.9 131.9C117.5 131.6 117.1 131.3 116.7 131.0C116.3 130.7 115.9 130.4 115.4 130.1C115.0 129.8 114.6 129.5 114.2 129.2C113.8 128.9 113.4 128.5 113.0 128.2C112.7 127.9 112.3 127.5 112.0 127.1C111.6 126.8 111.3 126.4 111.0 126.0C110.6 125.6 110.3 125.2 110.0 124.8C109.7 124.4 109.5 123.9 109.2 123.5C108.9 123.1 108.7 122.6 108.4 122.2C108.2 121.7 107.9 121.3 107.7 120.8C107.5 120.4 107.3 119.9 107.1 119.4C106.9 119.0 106.7 118.5 106.5 118.0C106.4 117.5 106.2 117.1 106.0 116.6C105.9 116.1 105.7 115.6 105.6 115.1C105.4 114.6 105.3 114.1 105.2 113.7C105.1 113.2 104.9 112.7 104.8 112.2C104.7 111.7 104.6 111.2 104.5 110.7C104.4 110.2 104.3 109.7 104.2 109.2C104.2 108.7 104.1 108.1 104.2 107.7C104.2 107.2 104.4 106.5 104.8 106.3Z' },
  { winkel: 209.4, d: 'M96.2 105.4C96.6 105.5 97.0 105.8 97.3 106.1C97.5 106.4 97.6 106.8 97.7 107.2C97.8 107.6 97.8 108.0 97.8 108.5C97.9 108.9 97.9 109.3 97.9 109.7C97.9 110.1 98.0 110.6 98.0 111.0C98.0 111.4 98.0 111.8 98.0 112.2C98.0 112.6 98.0 113.1 98.0 113.5C98.0 113.9 98.0 114.3 98.0 114.7C98.0 115.2 98.0 115.6 98.0 116.0C97.9 116.4 97.9 116.8 97.9 117.2C97.8 117.7 97.8 118.1 97.7 118.5C97.6 118.9 97.6 119.3 97.5 119.7C97.4 120.1 97.3 120.5 97.2 120.9C97.1 121.3 96.9 121.7 96.8 122.1C96.7 122.5 96.5 122.9 96.3 123.3C96.2 123.7 96.0 124.1 95.8 124.4C95.6 124.8 95.4 125.2 95.2 125.5C95.0 125.9 94.8 126.3 94.6 126.6C94.3 127.0 94.1 127.3 93.8 127.6C93.6 128.0 93.3 128.3 93.0 128.6C92.8 128.9 92.5 129.2 92.2 129.5C91.9 129.8 91.6 130.1 91.3 130.4C91.0 130.7 90.7 131.0 90.4 131.3C90.1 131.6 89.8 131.9 89.5 132.1C89.2 132.4 88.9 132.7 88.6 133.0C88.2 133.2 87.9 133.5 87.6 133.8C87.3 134.0 86.9 134.3 86.6 134.5C86.3 134.8 86.0 135.1 85.6 135.3C85.3 135.6 85.0 135.9 84.7 136.1C84.3 136.4 84.0 136.6 83.7 136.9C83.4 137.2 83.0 137.4 82.7 137.7C82.4 138.0 82.1 138.3 81.8 138.5C81.5 138.8 81.2 139.1 80.9 139.4C80.6 139.7 80.3 140.0 80.0 140.3C79.7 140.6 79.4 141.0 79.1 141.2C78.7 141.4 78.3 141.6 77.9 141.6C77.6 141.6 77.1 141.5 76.8 141.2C76.5 141.0 76.3 140.5 76.2 140.1C76.1 139.7 76.1 139.3 76.1 138.9C76.1 138.4 76.1 138.0 76.0 137.6C76.0 137.2 76.0 136.8 76.0 136.4C76.0 135.9 76.0 135.5 76.0 135.1C76.0 134.7 76.1 134.3 76.1 133.9C76.1 133.4 76.1 133.0 76.2 132.6C76.2 132.2 76.3 131.8 76.3 131.4C76.4 130.9 76.4 130.5 76.5 130.1C76.5 129.7 76.6 129.3 76.7 128.9C76.8 128.5 76.9 128.1 77.0 127.7C77.1 127.3 77.2 126.9 77.4 126.5C77.5 126.1 77.6 125.7 77.8 125.3C77.9 124.9 78.1 124.5 78.2 124.1C78.4 123.7 78.6 123.3 78.7 123.0C78.9 122.6 79.1 122.2 79.3 121.8C79.5 121.5 79.7 121.1 79.9 120.8C80.2 120.4 80.4 120.0 80.6 119.7C80.9 119.4 81.1 119.0 81.3 118.7C81.6 118.3 81.8 118.0 82.1 117.7C82.4 117.4 82.6 117.0 82.9 116.7C83.2 116.4 83.5 116.1 83.8 115.8C84.0 115.5 84.3 115.2 84.6 114.9C84.9 114.6 85.2 114.3 85.5 114.0C85.9 113.8 86.2 113.5 86.5 113.2C86.8 112.9 87.1 112.6 87.4 112.4C87.7 112.1 88.0 111.8 88.4 111.5C88.7 111.3 89.0 111.0 89.3 110.7C89.6 110.5 90.0 110.2 90.3 109.9C90.6 109.6 90.9 109.4 91.2 109.1C91.5 108.8 91.8 108.5 92.2 108.3C92.5 108.0 92.8 107.7 93.1 107.4C93.4 107.1 93.7 106.8 94.0 106.6C94.3 106.3 94.6 106.0 95.0 105.8C95.4 105.6 95.8 105.4 96.2 105.4Z' },
  { winkel: 332.3, d: 'M70.1 42.9C70.5 42.7 71.3 43.0 71.7 43.2C72.2 43.5 72.5 44.1 72.9 44.5C73.2 45.0 73.5 45.5 73.8 45.9C74.1 46.4 74.5 46.9 74.8 47.3C75.1 47.8 75.5 48.3 75.8 48.7C76.2 49.2 76.5 49.6 76.9 50.1C77.2 50.5 77.6 51.0 78.0 51.4C78.3 51.9 78.7 52.3 79.1 52.7C79.4 53.2 79.8 53.6 80.2 54.0C80.6 54.5 80.9 54.9 81.3 55.3C81.7 55.8 82.0 56.2 82.4 56.7C82.8 57.1 83.1 57.5 83.5 58.0C83.9 58.4 84.2 58.8 84.6 59.3C85.0 59.7 85.3 60.1 85.7 60.6C86.1 61.0 86.5 61.5 86.8 61.9C87.2 62.3 87.5 62.8 87.9 63.2C88.3 63.7 88.6 64.1 89.0 64.6C89.3 65.0 89.7 65.5 90.0 65.9C90.3 66.4 90.6 66.9 90.9 67.4C91.2 67.9 91.5 68.4 91.8 68.9C92.0 69.4 92.3 69.9 92.5 70.4C92.7 70.9 92.9 71.5 93.1 72.0C93.3 72.5 93.5 73.1 93.7 73.6C93.9 74.2 94.0 74.7 94.2 75.3C94.3 75.8 94.5 76.4 94.6 76.9C94.8 77.5 94.9 78.1 95.0 78.6C95.1 79.2 95.2 79.7 95.3 80.3C95.4 80.9 95.5 81.4 95.6 82.0C95.7 82.6 95.8 83.1 95.9 83.7C95.9 84.3 96.0 84.8 96.1 85.4C96.1 86.0 96.2 86.5 96.3 87.1C96.3 87.7 96.4 88.2 96.4 88.8C96.5 89.4 96.5 89.9 96.5 90.5C96.6 91.1 96.6 91.7 96.6 92.2C96.5 92.8 96.5 93.5 96.2 93.8C95.9 94.2 95.2 94.5 94.8 94.5C94.3 94.5 93.7 94.1 93.3 93.8C92.8 93.4 92.5 92.9 92.1 92.5C91.7 92.1 91.4 91.6 91.0 91.2C90.6 90.8 90.2 90.4 89.8 90.0C89.4 89.6 89.0 89.2 88.6 88.7C88.2 88.3 87.8 87.9 87.4 87.5C87.0 87.1 86.6 86.7 86.2 86.3C85.8 85.9 85.4 85.5 85.0 85.1C84.6 84.7 84.1 84.3 83.7 83.9C83.3 83.5 82.9 83.1 82.5 82.7C82.1 82.3 81.7 81.9 81.3 81.5C80.9 81.1 80.5 80.7 80.1 80.2C79.7 79.8 79.3 79.4 78.9 79.0C78.5 78.6 78.1 78.2 77.7 77.8C77.3 77.4 76.9 77.0 76.6 76.5C76.2 76.1 75.8 75.7 75.4 75.2C75.1 74.8 74.7 74.3 74.4 73.9C74.0 73.4 73.7 73.0 73.4 72.5C73.0 72.0 72.7 71.5 72.4 71.0C72.2 70.6 71.9 70.1 71.6 69.5C71.3 69.0 71.1 68.5 70.9 68.0C70.7 67.5 70.4 66.9 70.3 66.4C70.1 65.9 69.9 65.3 69.7 64.8C69.6 64.2 69.4 63.7 69.3 63.1C69.2 62.6 69.1 62.0 69.0 61.4C68.9 60.9 68.8 60.3 68.7 59.7C68.7 59.2 68.6 58.6 68.6 58.0C68.5 57.4 68.5 56.9 68.5 56.3C68.5 55.7 68.4 55.2 68.4 54.6C68.4 54.0 68.4 53.4 68.5 52.9C68.5 52.3 68.5 51.7 68.5 51.2C68.5 50.6 68.6 50.0 68.6 49.4C68.7 48.9 68.7 48.3 68.8 47.7C68.8 47.2 68.9 46.6 68.9 46.0C69.0 45.5 69.0 44.9 69.2 44.3C69.4 43.8 69.7 43.1 70.1 42.9Z' },
];
const STRICH = 3.0; // Strichbreite am Ende (viewBox 200 x 200)
const NS = 'http://www.w3.org/2000/svg';

// Weiche Kurven für die Bewegung
const klemme = (x) => Math.min(1, Math.max(0, x));
const abschnitt = (t, von, bis) => klemme((t - von) / (bis - von));
const sanft = (x) => x * x * (3 - 2 * x);
const rein_raus = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const raus = (x) => 1 - Math.pow(1 - x, 4);

// Schmetterling in ein <svg viewBox="0 0 200 200"> zeichnen
export function zeichne(svg, farbe = 'currentColor') {
  svg.setAttribute('viewBox', '0 0 200 200');
  const pfade = BLAETTER.map((b) => {
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', b.d);
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', farbe);
    p.setAttribute('stroke-linejoin', 'round');
    svg.append(p);
    return p;
  });
  return (t) => stelle(pfade, t);
}

// Zustand zur Zeit t (0 bis 1) setzen. Ablauf wie im Video, nur weich:
// 1. oben links erscheint das kleine Blatt und wächst (an dieser Stelle hängt der Fächer),
// 2. die anderen Blätter fächern sich daraus im Uhrzeigersinn um die Mitte auf,
//    wie die Rippen eines Handfächers: wer weiter weg muss, dreht schneller, keiner überholt,
// 3. alles setzt sich mit einem kleinen Nachfedern, der Strich wird kräftig.
const ANKER = Math.max(...BLAETTER.map((b) => b.winkel)); // das Blatt oben links bleibt stehen

function stelle(pfade, t) {
  const wachsen = raus(abschnitt(t, 0, 0.24));           // erstes Blatt taucht auf
  const faecher = rein_raus(abschnitt(t, 0.12, 0.62));    // Fächer öffnet sich
  // Eine ganze Umdrehung im Uhrzeigersinn, die sanft ausläuft und genau in der Endlage ankommt
  const kreis = -360 * (1 - raus(abschnitt(t, 0.02, 0.86)));
  const setzen = abschnitt(t, 0.74, 1);                   // Nachfedern am Ende
  const feder = Math.sin(setzen * Math.PI) * (1 - setzen);
  const groesse = 0.42 + 0.33 * wachsen + 0.25 * sanft(abschnitt(t, 0.18, 0.84)) + feder * 0.035;
  pfade.forEach((p, i) => {
    const weg = (BLAETTER[i].winkel - ANKER + 360) % 360; // so weit dreht dieses Blatt
    const gedreht = weg * faecher + feder * weg * 0.018;
    const winkel = gedreht - weg + kreis; // relativ zur Endlage, plus die gemeinsame Kreisdrehung
    const sichtbar = weg === 0 ? sanft(abschnitt(t, 0, 0.14)) : sanft(abschnitt(gedreht, 5, 28));
    // Jedes Blatt entfaltet sich aus dem Anker heraus: erst klein, dann volle Größe
    const eigen = weg === 0 ? 1 : 0.62 + 0.38 * sanft(abschnitt(gedreht, 0, 50));
    const g = groesse * eigen;
    p.setAttribute('transform', `rotate(${winkel.toFixed(3)} 100 100) translate(100 100) scale(${g.toFixed(4)}) translate(-100 -100)`);
    p.setAttribute('opacity', sichtbar.toFixed(3));
    p.setAttribute('stroke-width', (STRICH * (0.55 + 0.45 * sanft(abschnitt(t, 0.25, 0.95))) / g).toFixed(3));
  });
}

// Einmal abspielen; gibt ein Promise zurück, das am Ende erfüllt wird
export function spiele(svg, { dauer = 1700, farbe } = {}) {
  const stelleEin = zeichne(svg, farbe);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { stelleEin(1); return Promise.resolve(); }
  return new Promise((fertig) => {
    const start = performance.now();
    const bild = (jetzt) => {
      const t = Math.min(1, (jetzt - start) / dauer);
      stelleEin(t);
      if (t < 1) requestAnimationFrame(bild); else fertig();
    };
    stelleEin(0);
    requestAnimationFrame(bild);
  });
}

// ---------- Ladezeichen für die App ----------
// Die Blätter öffnen sich nacheinander im Uhrzeigersinn, dann dreht sich der Schmetterling im Kreis,
// solange die App lädt. Ein heller Schimmer läuft dabei von Blatt zu Blatt (wie bei einem Ladekreis).
// fertig() lässt die Drehung weich auslaufen, der Schmetterling steht genau aufrecht und federt kurz nach.
export function ladeKreis(svg, { farbe } = {}) {
  svg.replaceChildren();
  zeichne(svg, farbe);
  const pfade = [...svg.querySelectorAll('path')];
  // Reihenfolge: das Blatt oben links zuerst, dann im Uhrzeigersinn
  const blaetter = BLAETTER.map((b, i) => ({ i, weg: (b.winkel - ANKER + 360) % 360 }))
    .sort((a, b) => a.weg - b.weg).map((b, k) => ({ ...b, k }));
  const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const RUNDE = 1050;              // ms für eine Umdrehung beim Laden
  const OMEGA = 360 / RUNDE;       // Grad pro ms
  let start = performance.now(), zuletzt = start, winkel = 0, ende = null, fertigMelden = null;

  function zeichneBild(t, gruppe, schleife, setzen) {
    const atmen = 1 + 0.018 * Math.sin(t / 700 * Math.PI) * schleife;
    const feder = Math.sin(setzen * Math.PI) * (1 - setzen);
    blaetter.forEach(({ i, weg, k }) => {
      const auf = sanft(abschnitt(t, 110 * k, 110 * k + 560));          // dieses Blatt öffnet sich
      const eigen = -weg * (1 - raus(auf));                              // fächert aus dem Anker heraus
      const g = (0.55 + 0.45 * raus(auf)) * (0.86 + 0.14 * sanft(abschnitt(t, 0, 700))) * atmen * (1 + 0.04 * feder);
      // Schimmer: das "vorderste" Blatt ist ganz kräftig, die folgenden etwas blasser
      const lauf = ((t / RUNDE - k / 4) % 1 + 1) % 1;
      const schimmer = 1 - schleife * 0.45 * (1 - Math.pow(1 - lauf, 2));
      const p = pfade[i];
      p.setAttribute('transform', `rotate(${(gruppe + eigen).toFixed(2)} 100 100) translate(100 100) scale(${g.toFixed(4)}) translate(-100 -100)`);
      p.setAttribute('opacity', (sanft(Math.min(1, auf * 2.5)) * schimmer).toFixed(3));
      p.setAttribute('stroke-width', (STRICH * (0.62 + 0.38 * Math.max(setzen > 0 ? 1 : 0, sanft(abschnitt(t, 200, 900)) * 0.4)) / g).toFixed(3));
    });
  }

  function bild(jetzt) {
    const t = jetzt - start, dt = Math.min(50, jetzt - zuletzt); zuletzt = jetzt;
    if (!ende) {
      // Anlaufen und gleichmäßig drehen
      winkel += OMEGA * sanft(abschnitt(t, 250, 1000)) * dt;
      zeichneBild(t, winkel, sanft(abschnitt(t, 700, 1300)), 0);
      requestAnimationFrame(bild); return;
    }
    // Auslaufen: weiche Kurve (Hermite) vom aktuellen Winkel mit aktueller Geschwindigkeit bis genau aufrecht
    const s = klemme((jetzt - ende.ab) / ende.dauer);
    const h = s * s * (3 - 2 * s), h10 = s * s * s - 2 * s * s + s;
    const w = ende.von * (1 - h) + ende.bis * h + h10 * ende.dauer * ende.v;
    const nach = klemme((jetzt - ende.ab - ende.dauer) / 420);
    zeichneBild(t, s < 1 ? w : ende.bis, ende.schleife * (1 - sanft(s)), nach);
    if (nach < 1) requestAnimationFrame(bild); else setTimeout(fertigMelden, 160);
  }

  if (ruhig) { stelle(pfade, 1); return { fertig: () => Promise.resolve() }; }
  requestAnimationFrame(bild);
  return {
    fertig() {
      return new Promise((weiter) => {
        const jetzt = performance.now(), t = jetzt - start;
        const v = OMEGA * sanft(abschnitt(t, 250, 1000));
        const bis = Math.ceil((winkel + 150) / 360) * 360;
        const dauer = Math.min(1400, Math.max(700, 1.6 * (bis - winkel) / Math.max(v, 0.05)));
        fertigMelden = weiter;
        ende = { ab: jetzt, von: winkel, bis, v, dauer, schleife: sanft(abschnitt(t, 700, 1300)) };
      });
    },
  };
}
