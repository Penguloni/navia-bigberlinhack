# Navia

**A voice companion for seniors who live alone.** Ingrid talks to Navia like to a friend. Navia answers warmly, reminds her of her pills, and notices an emergency even when the Wi-Fi is down. Her daughter Anna sees one simple status on her phone: pill taken, talked today, or emergency. Never the conversations.

Built at **BIG BERLIN HACK**, 28 and 29 November 2026, by Lean Zuschlag (CODE University, BME) and Elina (CODE University, Design).

Track: **Going Offline (distil labs)**. Side challenges: Gemini, Gradium, Tavily, Vonage 2FA, Aikido.

## What it does

| Ingrid says | Navia does |
|---|---|
| "Wie wird das Wetter morgen?" | Gemini answers, using Tavily for today's weather. Gradium speaks the answer. |
| "So, meine Blutdrucktablette hab ich genommen." | Ticks the pill off. Anna's app shows "taken at 9:02". |
| *(9:00, no answer)* | Navia asks. After 30 minutes it asks again. After 60 minutes Anna gets a message. |
| "Ich komm vom Boden nicht mehr hoch." | Emergency. Anna gets an SMS via Vonage right away. Works offline: the check runs on the device, the SMS goes out as soon as the line is back. |
| "Ich bin vor Lachen fast vom Stuhl gefallen." | No alarm. A keyword list would have raised one. |

## How it works

```
 Ingrid speaks
     │
     ▼
 Gradium speech-to-text  ──(cloud)
     │
     ▼
 Intent model on the device  ──(local, offline, trained with distil labs, runs in Ollama)
     │
     ├── NOTFALL ─────────────► Vonage SMS to Anna (queued while offline)
     ├── TABLETTE_GENOMMEN ─► status "pill taken"
     ├── NOCH_NICHT ────► reminder in 30 minutes
     └── PLAUDERN ────────────► Gemini reply (+ Tavily search) ──► Gradium text-to-speech
                                                                   
 Anna's app: login with SMS code (Vonage Verify 2FA), live status via server-sent events.
 Only labels leave the flat. Conversations are kept in memory for 30 minutes, never stored.
```

## Going Offline: the trained model

The emergency check is a small model that runs on the device, so it works without internet.

- **Task:** classify one spoken German sentence from an older person into `NOTFALL`, `TABLETTE_GENOMMEN`, `NOCH_NICHT` or `PLAUDERN`.
- **Student:** `Qwen3-0.6B`, fine-tuned on the distil labs platform. **Teacher:** `zai.glm-5.3-flash-low-thinking`.
- **Data:** 60 hand-written seed sentences (`distil/train.jsonl`), expanded by distil labs synthetic data generation. 60 **held-out** test sentences (`distil/test.jsonl`, 15 emergencies) that were never used for training, with hard cases like old falls, other people's emergencies and idioms.
- **Run locally:** the trained adapter is converted to GGUF and served with Ollama on the laptop.
- **Compare:** `node tools/vergleich.js` runs the keyword list, the untrained base model and our model on the held-out sentences, offline. Results: [`docs/vergleich.md`](docs/vergleich.md).

Results are filled in below once training has finished.

| Method (held-out test, 60 sentences) | Correct | Emergencies missed (of 15) | False alarms |
|---|---|---|---|
| Keyword list | 37/60 | 7 | 6 |
| Base model Qwen3-0.6B | tbd | tbd | tbd |
| Navia model (distil labs) | tbd | tbd | tbd |

## Setup

Requirements: [Node.js](https://nodejs.org) 18 or newer. No npm packages needed. For the offline model: [Ollama](https://ollama.com).

```bash
git clone https://github.com/Penguloni/navia-bigberlinhack
cd navia-bigberlinhack
cp schluessel-vorlage.txt schluessel.txt   # then paste your API keys into schluessel.txt
node server.js                              # Windows: double-click "NAVIA STARTEN.bat"
```

Open:

- `http://localhost:3333/demo` demo view: the device at Ingrid's home on the left (with demo buttons), Anna's phone on the right
- `http://localhost:3333/navia` the device alone (press and hold the button or the space bar to talk, keys 1 to 5 for demo sentences)
- `http://localhost:3333/app` Anna's family app
- Add `?lang=de` to any page for German. Navia always answers in the language she was spoken to.

Every partner is optional: without a key Navia falls back (browser speech, rules instead of the model, simulated SMS marked as demo) and the device shows which partners are really connected.

Local model:

```bash
ollama create navia-sicherheit -f modell/Modelfile   # after downloading the trained model, see distil/README.md
ollama pull qwen3:0.6b                               # base model for the comparison
node eval/vergleich.js                               # keyword list vs. base model vs. our model, offline
```

## Project structure

```
server.js              the whole backend: pages, API, emergency flow, pill reminders, family login
lib/
  absicht.js           on-device safety model (Ollama) with keyword fallback
  gemini.js            conversation with Gemini, web search tool
  gradium.js           speech-to-text and text-to-speech
  tavily.js            web search
  vonage.js            emergency call, SMS, Verify 2FA
  clickhouse.js        status timeline (optional)
  sprache.js           German/English detection and all fixed sentences
  speicher.js          status and family profile (labels only, never conversations)
  einstellungen.js     reads schluessel.txt
  netz.js              network helper and the "Internet off" demo switch
public/                device (navia.html), family app (app.html), demo (demo.html), CSS, JS, fonts, logos
distil/                training data, config and pipeline for distil labs
eval/                  offline comparison on the held-out sentences
modell/                Ollama Modelfile (model weights are not in git)
material/              data and profile prepared before the hackathon
docs/                  API notes, video script, submission texts, planning from before the event
```

## APIs and tools

| Partner | Used for | Code |
|---|---|---|
| **distil labs** | Fine-tuning the on-device intent model (synthetic data, training, base vs. tuned evaluation) | `distil/` |
| **Google Gemini** | Navia's replies, with function calling for web search. Model configurable (`GEMINI_MODELL`) | `lib/gemini.js` |
| **Gradium** | Speech-to-text (`POST /api/speech/asr`) and text-to-speech (`POST /api/speech/tts`), German voice picked from the catalog | `lib/gradium.js` |
| **Tavily** | Current information (weather, news, football) as a Gemini tool | `lib/tavily.js` |
| **Vonage** | Emergency SMS (SMS API) and two-factor login for the family app (Verify v2) | `lib/vonage.js` |
| **Aikido** | Security scan of this repository | see below |
| Ollama | Runs the trained model locally | `lib/absicht.js` |

Full details: [`docs/APIS.md`](docs/APIS.md).

## Security

- API keys live in `schluessel.txt` / `.env`, both in `.gitignore`.
- The server listens on `127.0.0.1` only by default.
- Family login needs the registered phone number **and** an SMS code (Vonage Verify). Only the registered number can request a code, max 3 requests per 10 minutes, max 3 wrong codes, against SMS pumping.
- Session cookie: random 256 bit, `HttpOnly`, `SameSite=Strict`.
- Strict Content Security Policy, no inline scripts, same-origin check on every POST, path traversal check on static files, body size limits.
- No npm dependencies, so no supply chain to attack.

## What was prepared before the hackathon

To be transparent: the idea, the pitch deck, the brand (logo, colours, font) and a short film were made before 28 November. All code in this repository was written at the hackathon, starting 28 November 2026, 12:48 (see commit history). Logo and font files are reused from our brand assets.

## Team

- **Lean Zuschlag**, BME student at CODE University Berlin: product, build
- **Elina**, Design student at CODE University Berlin: design

## License

MIT
