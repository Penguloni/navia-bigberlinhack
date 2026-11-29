// Demo: beide Seiten in derselben Sprache laden (?lang=de für Deutsch).
// Klicker-Signale aus den Rahmen ans Pitch-Deck weiterreichen.
(function () {
  const zusatz = window.Navia.lang === 'de' ? '?lang=de' : '';
  // Helle Variante (?thema=creme): Rahmen und Gerät in Creme statt Abendpflaume
  const creme = new URLSearchParams(location.search).get('thema') === 'creme';
  if (creme) document.body.classList.add('thema-creme');
  const geraetZusatz = creme ? (zusatz ? zusatz + '&thema=creme' : '?thema=creme') : zusatz;
  document.getElementById('geraet').src = '/navia' + geraetZusatz;
  document.getElementById('handy').src = '/app' + zusatz;

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || !e.data.navia) return;
    if (window.top !== window) window.top.postMessage(e.data, '*');
  });
})();
