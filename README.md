# Navia

<p align="center"><img src="docs/bilder/banner.png" alt="Navia: a voice companion that is also a safety net. 35 of 36 emergencies caught, 130 ms on the device, 3 times more emergencies heard at full TV volume with ai-coustics." width="100%"></p>

<p align="center">
  <a href="https://youtu.be/cfjdp7AZaZA"><b>▶ Watch the 2-minute demo</b></a> &nbsp;|&nbsp;
  <a href="#on-device-emergency-model-works-offline">On-device model</a> &nbsp;|&nbsp;
  <a href="#works-with-the-tv-on-our-noise-test">Noise test</a> &nbsp;|&nbsp;
  <a href="docs/SECURITY.md">Security</a> &nbsp;|&nbsp;
  <a href="#setup">Setup</a>
</p>

<p align="center">
  <img alt="Track: Going Offline (distil labs)" src="https://img.shields.io/badge/track-Going%20Offline%20(distil%20labs)-965923">
  <img alt="Gemini" src="https://img.shields.io/badge/Google%20DeepMind-Gemini-55664F">
  <img alt="Gradium" src="https://img.shields.io/badge/voice-Gradium-55664F">
  <img alt="Tavily" src="https://img.shields.io/badge/search-Tavily-55664F">
  <img alt="distil labs" src="https://img.shields.io/badge/on--device%20model-distil%20labs-55664F">
  <img alt="Vonage" src="https://img.shields.io/badge/SMS%20%26%202FA-Vonage-55664F">
  <img alt="Aikido" src="https://img.shields.io/badge/security-Aikido-432712">
  <img alt="Entire" src="https://img.shields.io/badge/agent%20history-Entire-432712">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-7A6650">
</p>

**A voice companion for seniors who live alone.** Ingrid talks to Navia like to a friend. Navia answers warmly, reminds her of her pills, and notices an emergency even when the Wi-Fi is down. Her daughter Anna sees one simple status on her phone: pill taken, talked today, or emergency. Never the conversations.

**In numbers**

- **25.7 % to 95.8 %:** the small model before and after our distil labs training, on 144 held-out sentences (distil labs evaluation)
- **35 of 36** emergencies caught on 144 sentences the model never saw, **0 false alarms** (keyword list: 12 missed, 11 false alarms)
- **About 130 ms** to recognise an emergency on the device, **no internet needed**
- **8 of 8** emergencies caught with the TV on, and at full TV volume **ai-coustics triples** the hits (1 of 8 to 3 of 8)
- **About 2 s** from Ingrid's last word to Navia's voice (before: about 5 s)
- **Second check:** before Navia alerts the family, she asks once. "No" cancels, "yes" or 15 seconds of silence raise the alarm

Built at **BIG BERLIN HACK**, 28 and 29 November 2026, by Lean Zuschlag (CODE University, BME) and Elina (CODE University, Design).

Track: **Going Offline (distil labs)**. Partner technologies: distil labs, Google DeepMind (Gemini), Gradium, Tavily, Vonage, Aikido. Side challenges: Best use of voice with Gradium, Lock It Down with 2FA (Vonage), Most Secure Build (Aikido), Best use of Gemini, Best use of Tavily. Also used: ai-coustics SDK (voice focus against TV noise), Ollama, Entire (agent session history).

## What it does

| Ingrid says | Navia does |
|---|---|
| "Wie wird das Wetter morgen?" | Gemini answers, using Tavily for today's weather. Gradium speaks the answer. |
| "So, meine Abendtablette hab ich genommen." | Ticks the pill off. Anna's app shows "Pill 18:02". |
| *(18:00, no answer)* | Navia asks. After 30 minutes it asks again. After 60 minutes Anna gets a message. |
| "Ich komm vom Boden nicht mehr hoch." | Possible emergency. Navia first asks back: "Do you need help? Should I call Anna?" On "yes", a call for help, or no answer within 15 seconds, it calls Anna (Vonage Voice, otherwise Anna's app rings) and sends an SMS. Works offline: the check runs on the device, the call goes out as soon as the line is back. |
| *(loud talk in the room, a glass breaks)* | If that ever looks like an emergency, Ingrid just says "No, I'm fine" and nobody is called. This second check keeps the family from false alarms at night. |
| "Ich bin vor Lachen fast vom Stuhl gefallen." | No alarm. A keyword list would have raised one. |

<p align="center"><img src="docs/bilder/familien-app.jpg" alt="The family app: setup in a minute, status at a glance, messages to Mum, reminders that follow up" width="88%"></p>

## How it works

```mermaid
flowchart LR
  A(["Ingrid speaks"]) --> B["ai-coustics<br/>voice focus"]
  B --> C["Gradium<br/>speech-to-text"]
  C --> D{"On-device model<br/>about 130 ms, offline"}
  D -- "emergency or symptom" --> E["Second check<br/>Do you need help?"]
  E -- "yes, or 15 s silence" --> F["Call and SMS to Anna"]
  E -- "no" --> G["All clear"]
  D -- "pill taken, not yet" --> H["Status and reminder"]
  D -- "small talk" --> I["Gemini and Tavily"]
  I --> J["Gradium<br/>streaming voice"]
  F --> K[("Family app<br/>labels only")]
  H --> K
```

- **The emergency decision never depends on the cloud.** The local model decides first, also offline. Gemini only gets small talk, after the check.
- **Offline:** the model runs in Ollama on the device. A call that cannot go out waits and is sent as soon as the line is back.
- **Family app:** login with an SMS code (Vonage Verify), live status via server-sent events. Anna only ever gets labels with a time, never what Ingrid said. Speech is processed by Gradium (and small talk by Gemini) but never stored; conversations stay in memory for 30 minutes. Details: [what leaves the device](docs/SECURITY.md#what-leaves-the-device-precise).

## Gradium in five places

Gradium is Navia's ears and voice, not just one API call:

1. **Listening:** live speech-to-text with Gradium's end-of-turn detection. Navia waits 0.9 to 1.4 s after a finished sentence, and a 1.3 s thinking pause in the middle of a sentence no longer cuts Ingrid off (before: fixed 1.1 s silence).
2. **Speaking:** streaming text-to-speech over a connection that is already open. The first sound plays while Gemini is still finishing its answer. From Ingrid's last word to Navia's voice: about 2 to 2.5 s, before about 5 s (`eval/latenz.md`).
3. **Offline voice:** fixed sentences (emergency, reminders, the second check) are cached as Gradium audio, so Navia keeps her real voice when the Wi-Fi is down.
4. **Test bench:** `/pruefstand` speaks 16 test sentences in Navia's Gradium voice, mixes in TV voices and sends them back through Gradium speech-to-text. That is how our noise metric is measured.
5. **Keyword hints:** names from the family profile (Anna, the device's name) are passed to recognition, so "call Anna" is not misheard.

## On-device emergency model (works offline)

The emergency check is a small model that runs on the device, so it works without internet.

- **Task:** classify one spoken sentence from an older person, in German or English, into `NOTFALL` (emergency), `TABLETTE_GENOMMEN` (pill taken), `NOCH_NICHT` (not yet) or `PLAUDERN` (small talk).
- **Student:** `Qwen3-0.6B`, fine-tuned on the distil labs platform. **Teacher:** `zai.glm-5.3-flash-low-thinking`, judge `zai.glm-5.3-low-thinking`.
- **Data:** 240 seed sentences (`distil/train.jsonl`), expanded by distil labs synthetic data generation (German and English 2:1, easy and tricky cases). 144 **held-out** test sentences (`distil/test.jsonl`, 36 emergencies) that were never used for training, with hard cases like old falls, other people's emergencies and idioms ("I almost fell off my chair laughing").
- **Run locally:** the LoRA adapter is merged and converted to GGUF (8 bit, 610 MB) and served by Ollama as `navia-sicherheit` (`tools/modell_holen.sh`, `tools/gguf_bauen.sh`, `modell/Modelfile`).

<p align="center"><img src="docs/bilder/modell-ergebnis.jpg" alt="Keyword list 67 %, untrained small model 26 %, Navia trained with distil labs 96 %, misses 1 of 36 emergencies, no false alarm" width="88%"></p>

Results on the 144 held-out sentences, measured 28 November 2026:

| Method | Correct | Emergencies missed (of 36) | False alarms | Source |
|---|---|---|---|---|
| Keyword list | 96/144 (67 %) | 12 | 11 | `eval/vergleich.js` |
| Base model Qwen3-0.6B, untrained | 25.7 % | | | distil labs evaluation |
| **Navia model, distil labs, local in Ollama** | **138/144 (96 %)** | **1** | **0** | `eval/vergleich.js` (distil labs: 95.8 %) |

Base model vs trained model as reported by the distil labs platform for our SLM `0a39653f` (screenshot, 29 November 2026):

<p align="center"><img src="docs/bilder/distil-metriken.jpg" alt="distil labs metrics: base model 25.69 %, tuned model 95.83 % (Rouge, Binary, LLM-as-a-Judge), reference-free judge 25.00 % vs 93.06 %" width="70%"></p>

Details and every wrong answer: [`eval/ergebnisse.md`](eval/ergebnisse.md). The local run took 819 ms per sentence on a plain CPU (GitHub Codespace, no GPU) and 129 ms per sentence (median) on the pitch laptop, with identical answers.

## Not another check-in call

Most AI companions for older people are phone calls at set times. Between two calls, nobody knows how she is. Navia is a device that stays in the room.

| | Check-in calls | Navia |
|---|---|---|
| When | at fixed times, then the call ends | always there, she talks whenever she wants |
| Emergency | only noticed while a call is running | detected on the device in about 130 ms, also without internet |
| Hardware | none, it uses her phone | a fabric speaker on her table, 3D-printed prototype |
| Family | gets a report | writes messages that Navia reads aloud and can suggest topics to talk about |

## Testing with a real person (Oma-Test)

`NAVIA OMA-TEST STARTEN.bat` starts Navia for a test with a real older person over a secret link (phone or tablet), for example through the port forwarding in VS Code. Through the tunnel only the Navia page and its own endpoints are reachable; the family app, the demo controls, the test bench and the login stay local (`ueberTunnel()` and `gastDarf()` in `server.js`). The link expires after 6 hours, the test uses its own data folder (`daten-test`) and a neutral profile without Ingrid's story or medicine reminders.

## Works with the TV on: our noise test

<p align="center"><img src="docs/bilder/laerm-test.jpg" alt="Emergencies caught with TV voices in the room: 8 of 8 quiet, 8 of 8 TV on, 7 of 8 loud TV, and at the same volume as her voice 1 of 8 without and 3 of 8 with ai-coustics" width="88%"></p>

Our noise test: **does Navia still catch an emergency when the TV is on, without raising false alarms?** The test bench at `/pruefstand` (`public/js/pruefstand.js`) speaks 8 emergency sentences and 8 everyday sentences in Navia's voice (Gradium), mixes in three TV voices talking at the same time, runs Gradium speech-to-text once without and once with ai-coustics in front, and lets the on-device model decide. **Pass** means at least 7 of 8 emergencies caught and no false alarm.

Results, measured 28 November 2026 (one run, 8 + 8 sentences per level):

| TV volume | Emergencies caught, Gradium only | Emergencies caught, with ai-coustics | False alarms (only / with) | Word error rate (only / with) | Pass |
|---|---|---|---|---|---|
| Quiet room | 8/8 | 8/8 | 0 / 0 | 0 % / 0 % | ✅ |
| TV 10 dB below her voice | 8/8 | 8/8 | 0 / 0 | 29 % / 30 % | ✅ |
| TV 5 dB below her voice | 7/8 | 7/8 | 0 / 0 | 41 % / 40 % | ✅ |
| TV as loud as her voice (0 dB) | 1/8 | 3/8 | 0 / 1 | 92 % / 110 % | ❌ (3× better with ai-coustics) |

What this shows:
- Navia passes up to a loud TV (5 dB below her voice), with and without ai-coustics.
- When the TV is as loud as she is, ai-coustics triples the emergencies that get through (1 to 3 of 8). That is still not good enough, and with ai-coustics there was one false alarm. This is the next thing we are improving.
- The word error rate rises with the TV mostly because speech-to-text also writes down the TV voices (for example "and now ..."), which is why it can go above 100 %. A TV is speech too, so speech enhancement cannot simply remove it. Next test: household noise without speech (vacuum cleaner, dishes, street) and more sentences per level.
- How we want to pass the 0 dB level: focus on Ingrid's own voice (a short voice sample at setup, so the TV voices can be told apart), and a small on-device keyword check for "help" that runs before speech-to-text. Both fit the on-device design.

## How Navia differs from what exists

Companions for older people exist, open source and commercial. What we did not find is one that is also a safety net:

| | Companion talk | Hears an emergency itself | Works with the TV on (measured) | Works offline | Family sees status, not conversations |
|---|---|---|---|---|---|
| ElliQ (commercial robot) | yes | no, a review notes it cannot call emergency services | not published | not stated | not stated |
| Chatty Friend (open source, Raspberry Pi) | yes | no | not published | no (cloud realtime model) | no |
| care-voice (open source, daily check-in) | short check-in | flags concerning answers in a check-in | not published | yes (rules) | plain-language alerts to carers |
| **Navia** | yes | **yes, on-device model, 35 of 36** | **yes, 8 of 8, ai-coustics triples recall at full TV volume** | **yes** | **yes, labels only** |

Reviews of companion devices say the same thing again and again: they are companions, not safety systems, and a parent may say "I'm hurt" to the companion instead of pressing an alarm button. Navia is built for exactly that sentence.

Sources: [The Senior List, ElliQ review](https://www.theseniorlist.com/aging-in-place/elliq/), [Chatty Friend](https://github.com/Chapplication/chatty-friend), [care-voice](https://pypi.org/project/care-voice/), [AI Insights News, talking devices for seniors 2026](https://aiinsightsnews.net/?p=11866). Checked on 29 November 2026.

## Setup

Requirements: [Node.js](https://nodejs.org) 18 or newer. No npm packages needed. For the offline model: [Ollama](https://ollama.com).

```bash
git clone https://github.com/Penguloni/navia-bigberlinhack
cd navia-bigberlinhack
cp schluessel-vorlage.txt schluessel.txt   # optional: paste your API keys; without keys everything runs in fallback mode
node server.js                              # Windows: double-click "NAVIA STARTEN.bat"
```

On Windows there are three more shortcuts: `NAVIA DEMO STARTEN.bat` (family app without SMS login, only on this computer), `APP OEFFNEN.bat` (family app in a phone-sized window) and `PITCH STARTEN.bat` (the pitch deck on port 3344, with the live demo).

Open:

- `http://localhost:3333/demo` demo view: the device at Ingrid's home on the left (with demo buttons), Anna's phone on the right
- `http://localhost:3333/navia` the device alone (press and hold the button or the space bar to talk, keys 1 to 7 for demo sentences, 6 and 7 answer the second check)
- `http://localhost:3333/app` Anna's family app
- Add `?lang=de` to any page for German. Navia always answers in the language she was spoken to.

Every partner is optional: without a key Navia falls back (browser speech, a keyword list instead of the model, short replies from the family profile instead of Gemini, simulated SMS marked as demo) and the device shows which partners are really connected. On Windows, `NAVIA STARTEN.bat` also loads the trained model into Ollama when `modell/navia-sicherheit.gguf` (or the download in your Downloads folder) is there.

Local model:

```bash
bash tools/modell_holen.sh        # Linux: download the trained model, build the GGUF, load it into Ollama, run the comparison
node eval/vergleich.js - navia-sicherheit   # keyword list vs. our model, offline (add a base model name instead of - to compare it too)
```

Run the tests (no packages needed): `npm test`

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
pitch/deck/            the pitch deck for the final (open pitch/deck/index.html), see pitch/README.md
```

## APIs and tools

| Partner | Used for | Code |
|---|---|---|
| **distil labs** | Fine-tuning the on-device intent model (synthetic data, training, base vs. tuned evaluation) | `distil/` |
| **Google Gemini** | Navia's replies, with function calling for web search. Small talk on Gemini 3.5 Flash-Lite (about 0.6 s), real knowledge questions on Gemini 3.5 Flash (about 1.5 s), measured in `eval/latenz.md` | `lib/gemini.js` |
| **Gradium** | Speech-to-text (`POST /api/speech/asr`) and text-to-speech (`POST /api/speech/tts`), voices Nele (German) and Everly (English) | `lib/gradium.js` |
| **Tavily** | Current information (weather, football, opening hours, local news) as a Gemini tool | `lib/tavily.js` |
| News feeds (own code) | Today's top headlines from the Tagesschau, DW and BBC RSS feeds, cached for 10 minutes, so "What's new?" is answered in about one second. Tavily is the fallback. | `lib/nachrichten.js` |
| **ai-coustics** | Speech enhancement (Quail model, Node SDK) on every audio chunk before speech-to-text, so Navia still hears Ingrid with the TV on. Optional: without the package or key everything runs as before | `lib/aicoustics.js` |
| **Vonage** | Emergency call to Anna (Voice API), SMS alerts and two-factor login for the family app (Verify v2) | `lib/vonage.js` |
| **Aikido** | Security scan of this repository | [`docs/SECURITY.md`](docs/SECURITY.md) |
| Ollama | Runs the trained model locally | `lib/absicht.js` |
| Own code | Quiet-voice boost (up to 6x, before speech-to-text) and the noise test bench with our own metric | `lib/lautheit.js`, `/pruefstand` |

Full details: [`docs/APIS.md`](docs/APIS.md).

**Open source we build on:** Qwen3-0.6B as the base of our emergency model (Apache-2.0), Ollama (MIT) to run it, llama.cpp (MIT) for the GGUF conversion, three.js (MIT) for the 3D device, DeepFilterNet (MIT/Apache-2.0) and nara_wpe (MIT) to clean our phone recordings for the video, the Salamander Grand Piano samples (CC BY 3.0) for the music, and the fonts Source Serif 4, Manrope and Bricolage Grotesque (SIL Open Font License).

## Security

- API keys live in `schluessel.txt` / `.env`, both in `.gitignore`.
- The server listens on `127.0.0.1` only by default.
- DNS rebinding protection: requests with a foreign `Host` header are refused (`421`), so a malicious website cannot reach the device through your browser. Test endpoints only answer the device itself.
- Family login needs the registered phone number **and** an SMS code (Vonage Verify). Only the registered number can request a code, max 3 requests per 10 minutes, max 3 wrong codes, against SMS pumping.
- Session cookie: random 256 bit, `HttpOnly`, `SameSite=Strict`.
- Strict Content Security Policy, no inline scripts, same-origin check on every POST, path traversal check on static files, body size limits.
- No npm dependencies, so no supply chain to attack.
- Second check against false alarms: before alerting the family, Navia asks back once ("Do you need help? Should I call Anna?"). No cancels it, yes or 15 seconds of silence raise the alarm.

## Built with coding agents, traced with Entire

Two people built Navia in one weekend, with coding agents doing much of the typing. A diff alone does not say why an agent changed something, so we use [Entire](https://entire.com) to keep the reasoning next to the code:

- **Every agent commit links to its session.** Commits made by Claude Code carry an `Entire-Checkpoint` trailer. On Entire you can open the session behind it: the prompt, the tool calls, and the decisions. Example: commit `c8e6775` (second check against false alarms) links to the session of the same name.
- **Overview:** https://entire.com/gh/Penguloni/navia-bigberlinhack, all sessions: https://entire.com/gh/Penguloni/navia-bigberlinhack/sessions
- **Trails instead of pull requests.** The second safeguard (Navia asks once before it alerts the family) went through [Entire trail 1](https://entire.com/gh/Penguloni/-/trails/1): Claude Code wrote the tests (`npm test`), Entire's review agents scored the change (code review: pass, slop: low), and it was merged into main from the trail.
- **Mirror in the EU (Frankfurt).** Navia is about privacy for older people, so our code and agent history also live in an EU region, next to the US primary.

## What was prepared before the hackathon

To be transparent: the idea did not came up first on the Hackathon.,  All code in this repository was written at the hackathon, starting 28 November 2026, 12:48 (see commit history). The deck in `pitch/deck/` was first added to this repository on 28 November; its first version is from before the event, the measured numbers on slide 7 and the outlook on slide 11 were added during the hackathon. Logo and font files are reused from our brand assets. The product photo of Navia in corduroy on the device screen was generated at the hackathon (HeyGen, GPT Image 2.6) and recoloured per state in code.

## Team

- **Lean Zuschlag**, BME student at CODE University Berlin: product, build
- **Elina**, Design student at CODE University Berlin: design

## Credits for the demo video

- Piano: Salamander Grand Piano V3 by Alexander Holm, licensed under CC BY 3.0 (samples via sfzinstruments on GitHub). Music composed in code (`material/film/ton-v11.py`: driving opening, a beat on every scene change, heartbeat after the fall).
- Voice clean-up of our phone recordings: DeepFilterNet3 (MIT/Apache-2.0) and WPE dereverberation (nara_wpe), see `material/film/stimme-kette.py`.
- Navia's voice in the video is the real device voice (Gradium), taken from the device's sound cache.
- Voice-over: Elina from our team, recorded on a phone, used exactly as recorded, only cut to the scenes (`material/film/elina-original.py`); captions in `material/film/untertitel-elina.py`. An earlier version used Gradium text-to-speech (voice Garrett, `material/film/untertitel-v8.py`).
- App footage: the real family app, recorded locally in fallback mode with no keys, so no real calls or texts (`material/film/app-aufnahme.py`, scenes in `material/film/demo6.html`).

## License

MIT
