// Vonage: SMS an die Familie im Notfall und SMS-Code (2FA) beim Login in die Familien-App.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const einstellungen = require('./einstellungen');
const { hole, fehlerText } = require('./netz');

// Telefonnummer ins Format 4917612345678 bringen (ohne +, ohne Leerzeichen)
function normalisiereNummer(nummer) {
  let n = String(nummer || '').replace(/[^\d+]/g, '');
  if (n.startsWith('+')) n = n.slice(1);
  else if (n.startsWith('00')) n = n.slice(2);
  else if (n.startsWith('0')) n = '49' + n.slice(1); // deutsche Nummer ohne Vorwahl
  return n;
}

function basisAuth() {
  const roh = `${einstellungen.vonageSchluessel}:${einstellungen.vonageGeheimnis}`;
  return 'Basic ' + Buffer.from(roh).toString('base64');
}

function eingerichtet() {
  return Boolean(einstellungen.vonageSchluessel && einstellungen.vonageGeheimnis);
}

// SMS senden (Vonage SMS API)
async function sendeSms(an, text) {
  if (!eingerichtet()) throw new Error('Vonage ist nicht eingerichtet');
  const formular = new URLSearchParams({
    api_key: einstellungen.vonageSchluessel,
    api_secret: einstellungen.vonageGeheimnis,
    to: normalisiereNummer(an),
    from: einstellungen.vonageAbsender,
    text,
    type: 'unicode', // damit Umlaute ankommen
  });
  const antwort = await hole('https://rest.nexmo.com/sms/json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: formular.toString(),
  }, 15);
  if (!antwort.ok) throw new Error('Vonage SMS: ' + (await fehlerText(antwort)));
  const daten = await antwort.json();
  const erste = (daten.messages || [])[0] || {};
  if (erste.status !== '0') throw new Error('Vonage SMS abgelehnt: ' + (erste['error-text'] || 'unbekannt'));
  return { id: erste['message-id'] };
}

// 2FA Schritt 1: Code per SMS schicken (Vonage Verify v2)
async function starteVerifizierung(nummer) {
  if (!eingerichtet()) throw new Error('Vonage ist nicht eingerichtet');
  const antwort = await hole('https://api.nexmo.com/v2/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: basisAuth() },
    body: JSON.stringify({
      brand: 'Navia',
      locale: 'de-de',
      code_length: 6,
      channel_timeout: 300,
      workflow: [{ channel: 'sms', to: normalisiereNummer(nummer) }],
    }),
  }, 15);
  if (!antwort.ok) throw new Error('Vonage Verify: ' + (await fehlerText(antwort)));
  const daten = await antwort.json();
  return daten.request_id;
}

// 2FA Schritt 2: eingegebenen Code prüfen. Gibt true oder false zurück.
async function pruefeCode(anfrageId, code) {
  if (!eingerichtet()) throw new Error('Vonage ist nicht eingerichtet');
  if (!/^[a-f0-9-]{20,60}$/i.test(String(anfrageId))) return false; // nur gültige IDs in die URL
  const antwort = await hole(`https://api.nexmo.com/v2/verify/${anfrageId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: basisAuth() },
    body: JSON.stringify({ code: String(code).trim() }),
  }, 15);
  if (antwort.ok) return true;
  // 400 = falscher Code, 404/409/410 = abgelaufen oder schon benutzt
  if ([400, 404, 409, 410, 429].includes(antwort.status)) return false;
  throw new Error('Vonage Verify: ' + (await fehlerText(antwort)));
}

// ---------- Notruf-Anruf (Vonage Voice API) ----------
// Braucht eine Vonage Application mit Voice, den privaten Schlüssel als Datei und eine Vonage-Nummer.

function anrufEingerichtet() {
  return Boolean(einstellungen.vonageApplication && einstellungen.vonageNummer && schluesselPfad());
}

function schluesselPfad() {
  // Nur ein Dateiname im Navia-Ordner, kein Pfad (path.basename): so kann die Einstellung nirgendwo anders hinzeigen
  const pfad = path.join(einstellungen.wurzel, path.basename(String(einstellungen.vonageSchluesselDatei || 'private.key')));
  return fs.existsSync(pfad) ? pfad : null;
}

// JWT für Vonage selbst bauen (RS256), damit wir kein Zusatzpaket brauchen
function jwt() {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const jetzt = Math.floor(Date.now() / 1000);
  const kopfTeil = b64({ alg: 'RS256', typ: 'JWT' });
  const inhalt = b64({ application_id: einstellungen.vonageApplication, iat: jetzt, exp: jetzt + 300, jti: crypto.randomUUID() });
  const signatur = crypto.createSign('RSA-SHA256').update(`${kopfTeil}.${inhalt}`).sign(fs.readFileSync(schluesselPfad()), 'base64url');
  return `${kopfTeil}.${inhalt}.${signatur}`;
}

// Anna anrufen und eine Ansage vorlesen lassen (zweimal, damit man sie sicher versteht)
async function rufeAn(an, ansage, sprache = 'en') {
  if (!anrufEingerichtet()) throw new Error('Vonage-Anruf ist nicht eingerichtet');
  const sprachCode = sprache === 'de' ? 'de-DE' : 'en-GB';
  const antwort = await hole('https://api.nexmo.com/v1/calls', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt() },
    body: JSON.stringify({
      to: [{ type: 'phone', number: normalisiereNummer(an) }],
      from: { type: 'phone', number: normalisiereNummer(einstellungen.vonageNummer) },
      ncco: [
        { action: 'talk', text: ansage, language: sprachCode, style: 0 },
        { action: 'talk', text: ansage, language: sprachCode, style: 0 },
      ],
    }),
  }, 15);
  if (!antwort.ok) throw new Error('Vonage Anruf: ' + (await fehlerText(antwort)));
  return antwort.json();
}

module.exports = { sendeSms, starteVerifizierung, pruefeCode, normalisiereNummer, eingerichtet, rufeAn, anrufEingerichtet };
