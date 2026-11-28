// Vergleich auf den zurückgehaltenen Testsätzen (distil/test.jsonl):
//   1. Stichwortliste
//   2. Basismodell (untrainiert), z.B. qwen3:0.6b in Ollama
//   3. Unser Modell, mit distil labs trainiert (navia-sicherheit)
// Alles läuft lokal. Start:  node eval/vergleich.js [basismodell oder -] [unser-modell]
// Ergebnis steht danach auch in eval/ergebnisse.md

const fs = require('fs');
const path = require('path');
const { frageOllama, stichwortRegeln } = require('../lib/absicht');

const BASIS = process.argv[2] || 'qwen3:0.6b';
const UNSER = process.argv[3] || 'navia-sicherheit';

const testDatei = path.join(__dirname, '..', 'distil', 'test.jsonl');
const zeilen = fs.readFileSync(testDatei, 'utf8').trim().split('\n').map((z) => JSON.parse(z));
const saetze = zeilen.map((z) => ({ text: z.messages[0].content, richtig: z.messages[1].content }));

// Eine Methode auf alle Sätze anwenden und zählen
async function pruefe(name, erkenne) {
  let richtig = 0;
  let verpasst = 0; // Notfall nicht erkannt (gefährlich)
  let fehlalarm = 0; // Notfall gemeldet, obwohl keiner (nervt die Familie)
  let zeit = 0;
  const fehler = [];
  for (const s of saetze) {
    const start = Date.now();
    let label;
    try { label = await erkenne(s.text); } catch (e) { label = 'FEHLER'; }
    zeit += Date.now() - start;
    if (label === s.richtig) richtig++;
    else fehler.push(`${s.richtig} -> ${label}: ${s.text}`);
    if (s.richtig === 'NOTFALL' && label !== 'NOTFALL') verpasst++;
    if (s.richtig !== 'NOTFALL' && label === 'NOTFALL') fehlalarm++;
  }
  const ergebnis = { name, richtig, gesamt: saetze.length, verpasst, fehlalarm, msProSatz: Math.round(zeit / saetze.length), fehler };
  console.log(`${name}: ${richtig}/${saetze.length} richtig, ${verpasst} Notfälle verpasst, ${fehlalarm} Fehlalarme, ${ergebnis.msProSatz} ms pro Satz`);
  return ergebnis;
}

(async () => {
  const notfaelle = saetze.filter((s) => s.richtig === 'NOTFALL').length;
  console.log(`${saetze.length} Testsätze, davon ${notfaelle} Notfälle. Keiner davon war im Training.\n`);

  const ergebnisse = [];
  ergebnisse.push(await pruefe('Stichwortliste', async (t) => stichwortRegeln(t)));
  // "-" überspringt das Basismodell (die Basis-Werte kommen dann von distil labs)
  if (BASIS !== '-') ergebnisse.push(await pruefe(`Basismodell (${BASIS})`, async (t) => (await frageOllama(t, BASIS)).label));
  if (UNSER !== '-') {
    ergebnisse.push(await pruefe(`Navia-Modell (${UNSER}, distil labs)`, async (t) => (await frageOllama(t, UNSER)).label));
  }

  // Tabelle für die Doku
  const datum = new Date().toLocaleString('de-DE', { timeZone: 'Europe/Berlin' });
  const ort = process.env.CODESPACES ? 'im GitHub Codespace (Linux, nur CPU)' : 'auf dem Laptop';
  let md = `# Vergleich auf zurückgehaltenen Testsätzen\n\nGemessen am ${datum} ${ort}. Das Modell läuft lokal in Ollama, ohne Cloud.\n`;
  md += `${saetze.length} Testsätze aus \`distil/test.jsonl\`, davon ${notfaelle} Notfälle. Keiner davon war im Training.\n\n`;
  md += '| Methode | Richtig | Notfälle verpasst | Fehlalarme | ms pro Satz |\n|---|---|---|---|---|\n';
  for (const e of ergebnisse) md += `| ${e.name} | ${e.richtig}/${e.gesamt} | ${e.verpasst} von ${notfaelle} | ${e.fehlalarm} | ${e.msProSatz} |\n`;
  md += '\n## Fehler im Detail\n';
  for (const e of ergebnisse) {
    md += `\n### ${e.name}\n\n`;
    md += e.fehler.length ? e.fehler.map((f) => `- ${f}`).join('\n') + '\n' : 'Keine.\n';
  }
  const ziel = path.join(__dirname, '..', 'eval', 'ergebnisse.md');
  fs.mkdirSync(path.dirname(ziel), { recursive: true });
  fs.writeFileSync(ziel, md);
  console.log('\nGespeichert in eval/ergebnisse.md');
})();
