// Demo: beide Seiten in derselben Sprache laden (?lang=de für Deutsch).
// Klicker-Signale aus den Rahmen ans Pitch-Deck weiterreichen.
(function () {
  const zusatz = window.Navia.lang === 'de' ? '?lang=de' : '';
  document.getElementById('geraet').src = '/navia' + zusatz;
  document.getElementById('handy').src = '/app' + zusatz;

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || !e.data.navia) return;
    if (window.top !== window) window.top.postMessage(e.data, '*');
  });
})();
