// Kleiner lokaler Server für das Pitch-Deck (nur Node-Standard). Start: node server.js  ->  http://localhost:3344
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const PORT = Number(process.env.DECK_PORT || 3344);
const ROOT = __dirname;
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.md': 'text/plain; charset=utf-8', '.json': 'application/json; charset=utf-8' };

http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  // /renders/... kommt aus dem Nachbarordner ..\renders (Säulen-Renders, farben.json)
  let basis = p.startsWith('/renders/') ? path.resolve(ROOT, '..') : ROOT;
  // Intro-Video: das fertige aus hackathon-navia/video bevorzugen, sonst den Platzhalter in pitch-deck/video
  if (p.startsWith('/video/') && fs.existsSync(path.join(ROOT, '..', p))) basis = path.resolve(ROOT, '..');
  const datei = path.normalize(path.join(basis, p));
  if (!datei.startsWith(basis)) { res.writeHead(403); return res.end(); }
  fs.stat(datei, (err, st) => {
    if (err || !st.isFile()) {
      // Säulen-Liste fehlt noch: ruhig "null" liefern, das Deck nimmt dann die Platzhalter (kein Fehler in der Konsole)
      if (p === '/renders/saeule/farben.json') { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' }); return res.end('null'); }
      if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
      res.writeHead(404); return res.end('nicht gefunden');
    }
    const typ = TYPEN[path.extname(datei).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) { // nötig, damit Videos springen können
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      const start = m[1] ? parseInt(m[1], 10) : 0;
      const ende = m[2] ? parseInt(m[2], 10) : st.size - 1;
      res.writeHead(206, { 'Content-Type': typ, 'Content-Range': `bytes ${start}-${ende}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': ende - start + 1, 'Cache-Control': 'no-cache' });
      return fs.createReadStream(datei, { start, end: ende }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': typ, 'Content-Length': st.size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    fs.createReadStream(datei).pipe(res);
  });
}).listen(PORT, '127.0.0.1', () => console.log(`Navia Pitch-Deck: http://localhost:${PORT}`));
