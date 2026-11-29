// Wetter: echte Messwerte von Open-Meteo (kostenlos, ohne Schlüssel, etwa 0,3 Sekunden).
// Fragt Ingrid nach dem Wetter, bekommt Gemini die Werte gleich mit und muss nichts raten
// (vorher hat das schnelle Modell manchmal einfach eine Temperatur erfunden).
// Klappt Open-Meteo nicht, sucht Gemini wie bisher selbst mit Tavily.

const { hole } = require('./netz');

// Fragt sie nach dem Wetter? (Englisch und Deutsch)
const NACH_WETTER = /\b(weather|temperature|degrees?|forecast|how (warm|cold|hot)|is it (warm|cold|hot|raining|snowing|sunny)|rain(ing|y)?|snow(ing|y)?|sunny|umbrella|wetter|temperatur|grad|vorhersage|wie (warm|kalt)|ist es (warm|kalt|sonnig)|regen|regnet|schnee|schneit|sonnig|regenschirm|draußen)\b/i;

// Wettercodes (WMO) in Worten, auf Englisch: Gemini übersetzt selbst
const CODES = {
  0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'freezing fog',
  51: 'light drizzle', 53: 'drizzle', 55: 'heavy drizzle', 56: 'freezing drizzle', 57: 'freezing drizzle',
  61: 'light rain', 63: 'rain', 65: 'heavy rain', 66: 'freezing rain', 67: 'freezing rain',
  71: 'light snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains',
  80: 'light rain showers', 81: 'rain showers', 82: 'heavy rain showers', 85: 'snow showers', 86: 'heavy snow showers',
  95: 'thunderstorm', 96: 'thunderstorm with hail', 99: 'thunderstorm with hail',
};
const wort = (code) => CODES[code] || 'mixed weather';

// Bekannte Orte ohne Nachschlagen (schnell und ohne zweite Anfrage)
const ORTE = {
  berlin: [52.52, 13.405, 'Berlin'], münchen: [48.137, 11.575, 'Munich'], munich: [48.137, 11.575, 'Munich'], muenchen: [48.137, 11.575, 'Munich'],
  hamburg: [53.551, 9.994, 'Hamburg'], köln: [50.938, 6.96, 'Cologne'], cologne: [50.938, 6.96, 'Cologne'], frankfurt: [50.11, 8.682, 'Frankfurt'],
  stuttgart: [48.776, 9.183, 'Stuttgart'], dresden: [51.05, 13.738, 'Dresden'], leipzig: [51.34, 12.375, 'Leipzig'], düsseldorf: [51.227, 6.773, 'Düsseldorf'],
  ravensburg: [47.782, 9.612, 'Ravensburg'], kempten: [47.726, 10.315, 'Kempten'],
};

// Ort aus ihrer Frage ("Wetter in München") oder ihr Wohnort, sonst Berlin
async function findeOrt(text, wohnort) {
  const klein = String(text || '').toLowerCase();
  for (const [name, ort] of Object.entries(ORTE)) if (new RegExp(`\\b${name}\\b`, 'u').test(klein)) return ort;
  const heim = String(wohnort || '').trim().toLowerCase();
  if (ORTE[heim]) return ORTE[heim];
  if (heim) {
    // Unbekannter Wohnort: einmal bei Open-Meteo nachschlagen (nur Buchstaben, Leerzeichen und Bindestrich)
    const name = heim.replace(/[^\p{L} -]/gu, '').slice(0, 60);
    if (name) {
      try {
        const a = await hole(`https://geocoding-api.open-meteo.com/v1/search?count=1&format=json&language=en&name=${encodeURIComponent(name)}`, {}, 3);
        if (a.ok) {
          const r = ((await a.json()).results || [])[0];
          if (r && Number.isFinite(r.latitude) && Number.isFinite(r.longitude)) {
            ORTE[heim] = [r.latitude, r.longitude, String(r.name || wohnort).slice(0, 60)];
            return ORTE[heim];
          }
        }
      } catch { /* dann Berlin */ }
    }
  }
  return ORTE.berlin;
}

const speicher = new Map(); // Ortsname -> { zeit, daten }
const SPEICHERZEIT = 10 * 60 * 1000;

// Liefert { ort, zeit, jetzt: {...}, tage: [...] } oder wirft einen Fehler
async function wetter(text, wohnort) {
  const [lat, lon, name] = await findeOrt(text, wohnort);
  const alt = speicher.get(name);
  if (alt && Date.now() - alt.zeit < SPEICHERZEIT) return alt.daten;
  const url = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${lat}&longitude=${lon}`
    + '&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation'
    + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max'
    + '&timezone=Europe%2FBerlin&forecast_days=3';
  const a = await hole(url, {}, 4);
  if (!a.ok) throw new Error('Open-Meteo: HTTP ' + a.status);
  const d = await a.json();
  const c = d.current || {};
  const t = d.daily || {};
  if (!Number.isFinite(c.temperature_2m)) throw new Error('Open-Meteo: keine Werte');
  const rund = (x) => (Number.isFinite(x) ? Math.round(x) : null);
  const daten = {
    ort: name,
    zeit: Date.now(),
    jetzt: { grad: rund(c.temperature_2m), gefuehlt: rund(c.apparent_temperature), wetter: wort(c.weather_code), wind: rund(c.wind_speed_10m) },
    tage: (t.time || []).slice(0, 3).map((tag, i) => ({
      tag,
      max: rund((t.temperature_2m_max || [])[i]),
      min: rund((t.temperature_2m_min || [])[i]),
      regen: rund((t.precipitation_probability_max || [])[i]),
      wetter: wort((t.weather_code || [])[i]),
    })),
  };
  speicher.set(name, { zeit: Date.now(), daten });
  return daten;
}

// Für Gemini als kurzer Text (Information, keine Anweisung)
function alsText(w) {
  const namen = ['Today', 'Tomorrow', 'The day after tomorrow'];
  const tage = w.tage.map((t, i) => `${namen[i]}: ${t.wetter}, ${t.min} to ${t.max} °C, chance of rain ${t.regen} %.`).join(' ');
  return `Weather in ${w.ort}, measured by Open-Meteo ${Math.max(1, Math.round((Date.now() - w.zeit) / 60000))} min ago: `
    + `now ${w.jetzt.grad} °C (feels like ${w.jetzt.gefuehlt} °C), ${w.jetzt.wetter}, wind ${w.jetzt.wind} km/h. ${tage}`;
}

module.exports = { NACH_WETTER, wetter, alsText };
