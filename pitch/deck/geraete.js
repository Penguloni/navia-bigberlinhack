/* ============================================================
   NAVIA PITCH: GERÄTEFARBEN UND GERÄTEBILDER
   Reihenfolge beim Start:
   1. "saeule" unten: die Säulen-Renders aus ../renders/saeule/ (<id>-front.png).
      Geht auch per Doppelklick auf index.html. Fehlt ein Bild, fällt der Eintrag weg.
   2. Läuft das Deck über start-pitch.bat (Server), liest es zusätzlich
      ../renders/saeule/farben.json. Neue Farben dort erscheinen dann von selbst.
   3. Lädt kein Säulen-Bild, zeigt das Deck die alten runden Renders ("liste").

   Von Hand anpassen (1 Minute): Einträge ändern.
     id  = Dateiname ohne "-front.png"   de/en = Name   hex = Farbpunkt
   ============================================================ */
window.GERAETE = {
  ordner: "assets/geraet-echt/",
  // Zuschnitt der Säulen-PNGs (sie haben einen grauen Schattenboden): oben rechts unten links
  zuschnitt: "inset(0% 0% 0% 0%)", // Renders in assets/geraet-echt sind schon zugeschnitten (v8)
  wandSaeule: null,                  // Wandbild der Säule, z. B. "../renders/saeule/wand.png"; null = Knopf "An der Wand" aus
  wand: "assets/wandhalterung.jpg",  // Wandbild des alten runden Geräts (nur für die Ersatzliste)

  // Säulen (echtes Gerät aus Leans STL, renders/geraet-echt/, 25.11.2026)
  saeule: [
    { id: "abendpflaume", de: "Abendpflaume", en: "Evening plum",  hex: "#4B2A42", bild: "assets/geraet-echt/abendpflaume-front.webp" },
    { id: "burgunder",    de: "Burgunder",    en: "Burgundy",      hex: "#5A2329", bild: "assets/geraet-echt/burgunder-front.webp" },
    { id: "waldsamt",     de: "Waldsamt",     en: "Forest velvet", hex: "#29402F", bild: "assets/geraet-echt/waldsamt-front.webp" },
    { id: "tiefsee",      de: "Tiefsee",      en: "Deep sea",      hex: "#1F4950", bild: "assets/geraet-echt/tiefsee-front.webp" },
    { id: "mitternacht",  de: "Mitternacht",  en: "Midnight",      hex: "#1F2A43", bild: "assets/geraet-echt/mitternacht-front.webp" },
    { id: "creme",        de: "Creme",        en: "Cream",         hex: "#DFCDAE", bild: "assets/geraet-echt/creme-front.webp" }
  ],

  // Ersatz: alte runde Renders, falls keine Säulen-Bilder da sind
  liste: [
    { id: "salbei",     de: "Salbei",     en: "Sage",       hex: "#A9B9A3", bild: "assets/geraet/salbei.png" },
    { id: "terrakotta", de: "Terrakotta", en: "Terracotta", hex: "#D98C73", bild: "assets/geraet/terrakotta.png" },
    { id: "creme",      de: "Creme",      en: "Cream",      hex: "#E7E2DA", bild: "assets/geraet/creme.png" },
    { id: "taubenblau", de: "Taubenblau", en: "Dove blue",  hex: "#A3B5C8", bild: "assets/geraet/taubenblau.png" },
    { id: "anthrazit",  de: "Anthrazit",  en: "Charcoal",   hex: "#45423F", bild: "assets/geraet/anthrazit.png" }
  ]
};
