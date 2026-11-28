// Navia in 3D, ausgestellt wie ein Auto in der BMW-App:
// Stoffsäule in der gekauften Farbe, Lichtring oben (Farbe zeigt den Status), weicher Schatten am Boden.
// Das Modell wird hier im Code gebaut (kein Download nötig) und dreht sich langsam. Ziehen dreht es von Hand.

import * as THREE from '/vendor/three/three.module.min.js';

// Lichtfarben je Status
const LICHT = {
  gut: 0x7fd98a,      // ruhiges Grün
  still: 0xffa36c,    // warmes Licht im Ruhezustand (wie in den Renderings)
  tablette: 0xffa21f, // Bernstein
  notfall: 0xff2a14,  // Rot
  aktiv: 0xfff0d2,    // Mama redet gerade mit Navia: helles, warmes Weiß
  // Nur fürs Gerät auf der Bühne (navia.html)
  denkt: 0xffc98f,    // Navia überlegt: weiches Bernstein, pulsiert schneller
  spricht: 0x9fc29a,  // Navia spricht: Salbei wie im Design
};
// Diese Zustände pulsieren lebhaft (Gespräch läuft)
const LEBHAFT = ['aktiv', 'denkt', 'spricht'];

// Feines Stoffgewebe als Textur (zwei Linienraster mit etwas Rauschen)
function stoffTextur() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 2) {
    g.fillStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.06})`;
    g.fillRect(0, i, 256, 1);
    g.fillStyle = `rgba(0,0,0,${0.08 + Math.random() * 0.06})`;
    g.fillRect(i, 0, 1, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 6);
  return t;
}

// Weicher runder Schatten für den Boden
function schattenTextur() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const v = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  v.addColorStop(0, 'rgba(40,25,15,0.42)');
  v.addColorStop(0.55, 'rgba(40,25,15,0.12)');
  v.addColorStop(1, 'rgba(40,25,15,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

// Optionen fürs Gerät auf der Bühne (navia.html): dunkel = Abendszene mit Kantenlicht,
// ziehen = false (Tippen ist dort "Sprechen", nicht "Drehen"), drehen = Geschwindigkeit der Eigendrehung,
// blick = { hoehe, abstand, ziel }: Kamera tiefer setzen für die Seitenansicht
export function erstelleAusstellung(behaelter, { farbe = '#4B2A42', status = 'gut', dunkel = false, ziehen: ziehenErlaubt = true, drehen = 0.0035, blick = null } = {}) {
  const weniger = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  behaelter.appendChild(renderer.domElement);

  const szene = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  if (blick) {
    kamera.position.set(0, blick.hoehe, blick.abstand);
    kamera.lookAt(0, blick.ziel, 0);
  } else {
    kamera.position.set(0, 2.7, 6.1);
    kamera.lookAt(0, 0.66, 0);
  }

  // Studiolicht
  szene.add(new THREE.HemisphereLight(0xfff4e6, 0x8a7a6a, 1.5));
  const haupt = new THREE.DirectionalLight(0xffffff, 2.8);
  haupt.position.set(2.5, 4, 3.5);
  szene.add(haupt);
  const kante = new THREE.DirectionalLight(0xffe2c0, dunkel ? 3.2 : 1.4);
  kante.position.set(-3, 2, -2.5);
  szene.add(kante);
  if (dunkel) {
    // Abendszene: zweites Kantenlicht von rechts hinten, damit die dunkle Säule sich vom Raum abhebt
    const kante2 = new THREE.DirectionalLight(0xf0b482, 2.2);
    kante2.position.set(3.2, 1.6, -2.8);
    szene.add(kante2);
  }

  const navia = new THREE.Group();
  szene.add(navia);

  // Körper: Säule mit leicht gerundeten Kanten (Drehkörper)
  const r = 0.62;
  const h = 1.44; // so hoch wie die Renderings aus dem Pitch
  const kontur = [];
  kontur.push(new THREE.Vector2(0, 0));
  kontur.push(new THREE.Vector2(r - 0.05, 0));
  for (let i = 0; i <= 6; i++) { const w = (i / 6) * Math.PI / 2; kontur.push(new THREE.Vector2(r - 0.05 + Math.sin(w) * 0.05, 0.05 - Math.cos(w) * 0.05)); }
  kontur.push(new THREE.Vector2(r, h - 0.06));
  for (let i = 0; i <= 6; i++) { const w = (i / 6) * Math.PI / 2; kontur.push(new THREE.Vector2(r - 0.06 + Math.cos(w) * 0.06, h - 0.06 + Math.sin(w) * 0.06)); }
  kontur.push(new THREE.Vector2(0, h));
  const stoff = stoffTextur();
  const koerperMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(farbe), roughness: 0.92, metalness: 0, bumpMap: stoff, bumpScale: 0.6 });
  const koerper = new THREE.Mesh(new THREE.LatheGeometry(kontur, 96), koerperMat);
  navia.add(koerper);

  // Lichtring oben
  // Leuchtring ohne Licht-Berechnung, damit die Statusfarbe kräftig bleibt
  const ringMat = new THREE.MeshBasicMaterial({ color: LICHT[status] || LICHT.gut, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.02, 16, 140), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = h + 0.003;
  navia.add(ring);

  // Lichtschein um den Ring (weiche Scheibe)
  const scheinTex = schattenTextur();
  const scheinMat = new THREE.MeshBasicMaterial({ map: scheinTex, color: LICHT[status] || LICHT.gut, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const schein = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), scheinMat);
  schein.rotation.x = -Math.PI / 2;
  schein.position.y = h + 0.006;
  navia.add(schein);

  // Knopf in der Mitte
  const knopf = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.105, 0.035, 48),
    new THREE.MeshStandardMaterial({ color: 0xcaa57c, roughness: 0.45, metalness: 0.25 })
  );
  knopf.position.y = h + 0.012;
  navia.add(knopf);

  // Abendszene: der Ring wirft farbiges Licht auf den oberen Stoffrand (wie in einem dunklen Wohnzimmer)
  let glut = null;
  if (dunkel) {
    glut = new THREE.PointLight(LICHT[status] || LICHT.gut, 2.4, 3.2, 2);
    glut.position.set(0, h + 0.32, 0);
    navia.add(glut);
  }

  // Schatten am Boden
  const boden = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: schattenTextur(), transparent: true, depthWrite: false }));
  boden.rotation.x = -Math.PI / 2;
  boden.position.y = -0.002;
  szene.add(boden);

  // Größe an den Behälter anpassen (der Behälter kann wechseln, siehe zeigeIn)
  const leinwand = renderer.domElement;
  leinwand.style.touchAction = 'pan-y'; // senkrecht scrollen bleibt möglich
  function groesse() {
    const w = behaelter.clientWidth;
    const hh = behaelter.clientHeight;
    if (!w || !hh) return; // Ansicht gerade versteckt
    renderer.setSize(w, hh, false);
    kamera.aspect = w / hh;
    kamera.updateProjectionMatrix();
  }
  const beobachter = new ResizeObserver(groesse);
  beobachter.observe(behaelter);
  groesse();

  // Drehen mit Finger oder Maus, sonst langsam von selbst
  let drehung = 0.4;
  let ziehen = null;
  let schwung = 0;
  if (ziehenErlaubt) leinwand.addEventListener('pointerdown', (e) => { ziehen = e.clientX; leinwand.setPointerCapture(e.pointerId); });
  leinwand.addEventListener('pointermove', (e) => {
    if (ziehen === null) return;
    schwung = (e.clientX - ziehen) * 0.01;
    drehung += schwung;
    ziehen = e.clientX;
  });
  const loslassen = () => { ziehen = null; };
  leinwand.addEventListener('pointerup', loslassen);
  leinwand.addEventListener('pointercancel', loslassen);

  // Auftritt: Navia steigt sanft auf
  let auftritt = weniger ? 1 : 0;
  let zielFarbe = new THREE.Color(farbe);
  let zielLicht = new THREE.Color(LICHT[status] || LICHT.gut);
  let pulsStark = status === 'notfall';
  let pulsAktiv = LEBHAFT.includes(status);
  let druck = 0; // Knopf kurz eindrücken (Rückmeldung beim Antippen)
  let zielGroesse = new THREE.Vector3(1, 1, 1); // Navia oder Navia Mini
  const uhr = new THREE.Clock();

  function bild() {
    const t = uhr.getElapsedTime();
    auftritt = Math.min(1, auftritt + 0.018);
    const e = 1 - Math.pow(1 - auftritt, 3);
    navia.position.y = (1 - e) * -0.35;
    leinwand.style.opacity = String(e);

    if (ziehen === null) {
      schwung *= 0.94;
      drehung += weniger ? 0 : drehen + schwung;
    }
    navia.rotation.y = drehung;

    // Farben weich überblenden
    koerperMat.color.lerp(zielFarbe, 0.08);
    ringMat.color.lerp(zielLicht, 0.08);
    scheinMat.color.lerp(zielLicht, 0.08);

    // Navia Mini: kleiner und flacher, weich überblendet
    navia.scale.lerp(zielGroesse, 0.08);

    // Ring atmet; im Notfall schneller und heller, beim Reden lebhaft
    const takt = pulsStark ? 5 : pulsAktiv ? 3.4 : 1.6;
    const atem = weniger ? 0.8 : 0.5 + 0.5 * Math.sin(t * takt);
    scheinMat.opacity = pulsStark ? 0.4 + atem * 0.5 : 0.3 + atem * 0.3;
    if (glut) {
      glut.color.lerp(zielLicht, 0.08);
      glut.intensity = pulsStark ? 2.2 + atem * 2.4 : 1.6 + atem * 1.4;
    }
    // Knopf federt nach dem Drücken zurück
    druck *= 0.82;
    knopf.position.y = h + 0.012 - druck * 0.018;

    renderer.render(szene, kamera);
    requestAnimationFrame(bild);
  }
  bild();

  return {
    // Dasselbe Modell in eine andere Ansicht holen (nur ein 3D-Fenster für die ganze App)
    zeigeIn(neu) {
      if (neu === behaelter) return;
      beobachter.unobserve(behaelter);
      behaelter = neu;
      behaelter.appendChild(leinwand);
      beobachter.observe(behaelter);
      groesse();
      if (!weniger) auftritt = 0.35; // kurz neu aufsteigen
    },
    setzeFarbe(hex) { zielFarbe = new THREE.Color(hex); },
    setzeStatus(s) { zielLicht = new THREE.Color(LICHT[s] || LICHT.gut); pulsStark = s === 'notfall'; pulsAktiv = LEBHAFT.includes(s); },
    drueck() { druck = 1; },
    setzeModell(m) { zielGroesse = m === 'mini' ? new THREE.Vector3(0.8, 0.62, 0.8) : new THREE.Vector3(1, 1, 1); },
  };
}
