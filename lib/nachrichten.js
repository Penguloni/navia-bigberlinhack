// Nachrichten des Tages für "Was gibt es Neues?" und "Was steht in der Zeitung?"
//
// Woher: die Top-Meldungen echter Nachrichtenredaktionen als RSS (Tagesschau, DW, BBC).
// Das sind genau die Schlagzeilen, die dort gerade oben stehen, in der Reihenfolge der Redaktion.
// Kostenlos, ohne Schlüssel, in etwa 0,3 Sekunden da. Klappt das nicht, fragen wir Tavily.
// Alles wird 10 Minuten gemerkt, damit Navia sofort antworten kann.

const { hole, textMitGrenze } = require('./netz');
const tavily = require('./tavily');

const FEEDS = {
  de: [
    { url: 'https://www.tagesschau.de/index~rss2.xml', seite: 'tagesschau.de', anzahl: 8 },
  ],
  en: [
    { url: 'https://rss.dw.com/rdf/rss-en-top', seite: 'dw.com', anzahl: 5 },
    { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', seite: 'bbc.com', anzahl: 4 },
  ],
};
const SPEICHERZEIT = 10 * 60 * 1000;
const speicher = {}; // sprache -> { zeit, liste }
const laeuft = {}; // sprache -> laufender Abruf

// Text aus dem XML holen: CDATA auspacken, HTML-Reste und Sonderzeichen-Codes entfernen
function sauber(text) {
  return String(text || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function feld(eintrag, name) {
  const treffer = eintrag.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return treffer ? sauber(treffer[1]) : '';
}

async function leseFeed({ url, seite, anzahl }) {
  const antwort = await hole(url, { headers: { 'User-Agent': 'Navia/1.0 (voice companion)' } }, 5);
  if (!antwort.ok) throw new Error(`${seite}: HTTP ${antwort.status}`);
  const xml = await textMitGrenze(antwort, 2 * 1024 * 1024); // höchstens 2 MB
  const eintraege = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  return eintraege.slice(0, anzahl).map((e) => ({
    titel: feld(e, 'title'),
    inhalt: feld(e, 'description').slice(0, 220),
    seite,
    zeit: Date.parse(feld(e, 'pubDate') || feld(e, 'dc:date')) || null,
  })).filter((e) => e.titel);
}

async function hole_(l) {
  const ergebnisse = await Promise.allSettled(FEEDS[l].map(leseFeed));
  const liste = ergebnisse.flatMap((e) => (e.status === 'fulfilled' ? e.value : []));
  ergebnisse.filter((e) => e.status === 'rejected').forEach((e) => console.log('Nachrichten:', e.reason.message));
  if (liste.length >= 3) return { zeit: Date.now(), liste };
  // Ersatz: Tavily-Suche auf seriösen Nachrichtenseiten
  const ersatz = await tavily.schlagzeilen(l);
  return ersatz && ersatz.liste.length ? ersatz : null;
}

// Liefert { zeit, liste: [{ titel, inhalt, seite, zeit }] } oder null
async function schlagzeilen(sprache = 'en') {
  const l = sprache === 'de' ? 'de' : 'en';
  const alt = speicher[l];
  if (alt && Date.now() - alt.zeit < SPEICHERZEIT) return alt;
  if (!laeuft[l]) {
    laeuft[l] = hole_(l)
      .then((neu) => { if (neu) speicher[l] = neu; return speicher[l] || null; })
      .finally(() => { laeuft[l] = null; });
  }
  try { return await laeuft[l]; } catch (fehler) {
    console.log('Nachrichten:', fehler.message);
    return alt || null; // lieber etwas ältere Nachrichten als gar keine
  }
}

module.exports = { schlagzeilen };
