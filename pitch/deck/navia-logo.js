// Navia in Überschriften immer als Wortmarke (Logo), nicht als normale Schrift.
// Die Texte kommen aus texte-v11.js (auch beim Sprachwechsel neu), darum beobachten wir die Überschriften.
(function () {
  var LOGO = 'assets/logo/neu/navia-wortmarke-braun.png';
  var WAHL = '.m-folie .m-titel, .m11 .m-titel, .folie h1';

  // In einem Element jedes "Navia" (als eigenes Wort) durch das Logo ersetzen
  function ersetze(el) {
    if (!el || el.querySelector('.navia-logo-inline')) return;
    var wege = [];
    var gaenger = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    while (gaenger.nextNode()) if (/\bNavia\b/.test(gaenger.currentNode.nodeValue)) wege.push(gaenger.currentNode);
    wege.forEach(function (knoten) {
      var teile = knoten.nodeValue.split(/\b(Navia)\b/);
      var stueck = document.createDocumentFragment();
      teile.forEach(function (t) {
        if (t === 'Navia') {
          var bild = document.createElement('img');
          bild.src = LOGO;
          bild.alt = 'Navia';
          bild.className = 'navia-logo-inline';
          stueck.appendChild(bild);
        } else if (t) {
          stueck.appendChild(document.createTextNode(t));
        }
      });
      knoten.parentNode.replaceChild(stueck, knoten);
    });
  }

  function alle() { document.querySelectorAll(WAHL).forEach(ersetze); }

  // Beim Start und immer, wenn sich Text in einer Überschrift ändert (Sprachwechsel)
  var beobachter = new MutationObserver(function (liste) {
    liste.forEach(function (m) {
      var el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      var titel = el && el.closest && el.closest(WAHL);
      if (titel) ersetze(titel);
    });
  });
  function los() {
    alle();
    document.querySelectorAll(WAHL).forEach(function (t) { beobachter.observe(t, { childList: true, characterData: true, subtree: true }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', los); else los();
  // Sicherheitshalber nach dem Setzen der Texte noch einmal
  setTimeout(alle, 300);
  setTimeout(alle, 1200);
})();
