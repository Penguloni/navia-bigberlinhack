// Pop-up zum Verbinden (Entwurf). Zeigt Navia in ihrer Farbe und "verbindet" sie mit der App.
// Die Verbindung ist hier nur gespielt: nach kurzer Zeit gilt Navia als verbunden.

const { t, lang, FARBEN } = window.Navia;
const $ = (id) => document.getElementById(id);
const pop = $('pop');

// Hinten die App in derselben Sprache
$('hinten').src = '/app' + (lang === 'de' ? '?lang=de' : '');

// Farbe aus der Adresse, zum Beispiel ?farbe=tiefsee. Sonst Abendpflaume.
const gewuenscht = new URLSearchParams(location.search).get('farbe');
const farbe = FARBEN.find((f) => f.id === gewuenscht) || FARBEN[0];
pop.style.setProperty('--f', farbe.hex);
if (farbe.id === 'creme') pop.style.setProperty('--knopf', 'var(--pflaume)');
$('geraetBild').src = `/img/geraet-strick/${farbe.id}.webp`;
$('farbName').textContent = farbe[lang];

// Texte
$('popUnter').textContent = t.verbinden.unter;
$('verbinden').textContent = t.verbinden.knopf;
$('spaeter').textContent = t.verbinden.spaeter;
$('schliessen').setAttribute('aria-label', t.verbinden.schliessen);

// Verbinden: Ring läuft, danach Haken und "Verbunden"
$('verbinden').addEventListener('click', () => {
  if (pop.classList.contains('fertig')) return schliessen();
  pop.classList.add('verbindet');
  $('popUnter').textContent = t.verbinden.laeuft;
  $('verbinden').textContent = t.verbinden.laeuft;
  setTimeout(() => {
    pop.classList.remove('verbindet');
    pop.classList.add('fertig');
    $('popUnter').textContent = t.verbinden.fertigText;
    $('verbinden').textContent = t.verbinden.fertig;
  }, 2500);
});

// Schließen: Blatt fährt nach unten weg, dann weiter zur App
function schliessen() {
  pop.style.transition = 'transform .45s cubic-bezier(.4, 0, 1, 1)';
  pop.style.transform = 'translateY(115%)';
  setTimeout(() => { location.href = '/app' + (lang === 'de' ? '?lang=de' : ''); }, 450);
}
$('schliessen').addEventListener('click', schliessen);
$('spaeter').addEventListener('click', schliessen);
