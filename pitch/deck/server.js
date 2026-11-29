// Kleiner lokaler Server für das Pitch-Deck (nur Node-Standard). Start: node server.js  ->  http://localhost:3344
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const PORT = Number(process.env.DECK_PORT || 3344);
const ROOT = __dirname;
const NACHBAR = path.resolve(ROOT, '..');
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.md': 'text/plain; charset=utf-8', '.json': 'application/json; charset=utf-8' };

// Ausgeliefert wird nur, was in dieser Liste steht (Adresse -> Datei). Der Pfad zum Lesen kommt
// immer aus der Liste, nie aus der Anfrage: so kann niemand mit ../ an andere Dateien.
// Quellen: der Deck-Ordner selbst, dazu ..\renders (Säulen-Renders) und ..\video (fertiges Intro-Video, hat Vorrang).
let DATEIEN = new Map();
let letzteListe = 0;
function liste(ordner, vorne, ziel) {
  let eintraege = [];
  try { eintraege = fs.readdirSync(ordner, { withFileTypes: true }); } catch { return; }
  for (const e of eintraege) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const voll = path.join(ordner, e.name);
    const adresse = vorne + '/' + e.name;
    if (e.isDirectory()) liste(voll, adresse, ziel);
    else if (e.isFile()) ziel.set(adresse, voll);
  }
}
function neuLesen() {
  const neu = new Map();
  liste(ROOT, '', neu);
  liste(path.join(NACHBAR, 'renders'), '/renders', neu);
  liste(path.join(NACHBAR, 'video'), '/video', neu); // überschreibt den Platzhalter in deck/video
  DATEIEN = neu;
  letzteListe = Date.now();
}
neuLesen();

http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); }
  if (p === '/') p = '/index.html';
  if (!DATEIEN.has(p) && Date.now() - letzteListe > 2000) neuLesen(); // gerade neu abgelegt?
  const datei = DATEIEN.get(p);
  if (!datei) {
    // Säulen-Liste fehlt noch: ruhig "null" liefern, das Deck nimmt dann die Platzhalter (kein Fehler in der Konsole)
    if (p === '/renders/saeule/farben.json') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' }); return res.end('null'); }
    if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
    res.writeHead(404); return res.end('nicht gefunden');
  }
  fs.stat(datei, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('nicht gefunden'); }
    const typ = TYPEN[path.extname(datei).toLowerCase()] || 'application/octet-stream';
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) { // nötig, damit Videos springen können
      const start = m[1] ? parseInt(m[1], 10) : Math.max(0, st.size - parseInt(m[2], 10));
      const ende = m[1] && m[2] ? Math.min(parseInt(m[2], 10), st.size - 1) : st.size - 1;
      if (start > ende || start >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { 'Content-Type': typ, 'Content-Range': `bytes ${start}-${ende}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': ende - start + 1, 'Cache-Control': 'no-cache' });
      return fs.createReadStream(datei, { start, end: ende }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': typ, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    fs.createReadStream(datei).pipe(res);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`Navia Pitch-Deck: http://localhost:${PORT}`));
