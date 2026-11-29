# Security

Navia runs in the home of an older person and talks to her family. A mistake here does not leak a password; it calls the daughter at night or stays silent in an emergency. That shapes what we protect.

## What we protect

| Asset | Why it matters | How we protect it |
|---|---|---|
| The emergency alarm | Must fire when needed, must not be faked, must not wake the family for nothing | Only the on-device classifier can raise it, never the LLM. Prompt injection cannot trigger or suppress it (`eval/stresstest.md`). Second check: Navia asks back once before alerting; "no" cancels, "yes" or silence for 15 seconds raises the alarm |
| What Ingrid says | Health and private life | Conversations stay in memory for 30 minutes and are never stored. The family only gets labels with a time. For processing, audio goes to Gradium and small talk to Gemini (see below) |
| The family app | Shows status and lets the family send a message to the device | SMS code (Vonage Verify) for the one registered number, 3 codes per 10 minutes, 3 wrong tries, 256 bit session cookie, HttpOnly, SameSite=Strict |
| API keys and credit | Gemini, Gradium, Tavily cost money | Keys only in `schluessel.txt` (git-ignored). Test endpoints only from the device itself |

## Measures in the code (`server.js`)

- Listens on `127.0.0.1` only by default.
- **DNS rebinding protection:** requests whose `Host` header is not this machine (localhost, own IP addresses) or listed in `ERLAUBTE_HOSTS` get `421`. Without this check a malicious website could point its domain at 127.0.0.1 and control the device from the browser of anyone on the same computer.
- Same-origin check on every POST (CSRF).
- `/api/test/*` (noise test bench, model comparison) only from the device itself, so nobody on the network can burn API credit.
- Strict Content Security Policy without inline scripts, `nosniff`, `no-referrer`, microphone only for our own pages.
- Path traversal check on static files, body size limits on every request (64 KB JSON, 3 MB audio).
- No npm dependencies in the core, so no supply chain to attack. The optional ai-coustics SDK is the only package.

## Known limits (honest)

- The device endpoints have no login, because the device and the server are the same box. With `HOST=0.0.0.0` other devices in the Wi-Fi only get the family app (with SMS login); the device API, the demo, live data and the test bench answer only on the machine itself.
- Sessions live in memory; a server restart logs the family out.
- No HTTPS in the local demo. A product would put the family app behind TLS.

## Aikido scan

Scan of `Penguloni/navia-bigberlinhack` with Aikido Security on 29 November 2026, then fixed and scanned again the same morning.

**First scan: 9 findings** (7 open, 2 auto-ignored by Aikido as false positives)

| Category | Severity | Where | What we did |
|---|---|---|---|
| SQL injection (string-built query) | High | `lib/clickhouse.js` | Values only as ClickHouse query parameters (`param_person`), never in the SQL text |
| XSS via `innerHTML` / `insertAdjacentHTML` | High | family app, pitch deck, live demo | No HTML sinks left: SVG icons via `DOMParser`, server data only as `textContent` |
| XSS via URL parameter | High | `pitch/deck/deck.js` | Live-demo address from the URL only if it is http(s) on this machine |
| File inclusion (path from request) | High | `server.js`, `pitch/deck/server.js` | Static files only from a list built at start; the read path never comes from the request |
| XSS via `innerHTML` | Medium | video scene pages in `material/film/` | Same safe helper as above |
| File inclusion (path from input) | Medium | Python tools | Fixed file lists, validated names |
| Dangerous use of `assert` | Low | Python tools | Replaced by explicit errors |
| Missing lockfile | Info | repository | `package-lock.json` added, `npm audit`: 0 vulnerabilities |
| Template injection, jQuery DOM | High (auto-ignored) | `navia3d.js`, `film3.html` | False positives: three.js `renderer.render`, no jQuery in the file |

**Second scan: 0 open issues** (7 solved).

![Aikido after the fixes: 0 open issues](aikido-scan.jpg)

## What leaves the device (precise)

- **Ingrid's audio** goes to Gradium for speech-to-text, because the device has no speech recognition of its own. If Gradium cannot be reached, the browser's recognition takes over, on the device first. The browser's own online service is a single switch: `BROWSER_CLOUD=nein` turns it off (our demo keeps it on, because the demo only simulates being offline).
- **Her words** go to Gemini only after the local safety model has checked them (about 130 ms). Emergencies and suspected emergencies are never sent to Gemini.
- **Search questions** go to Tavily when Gemini needs current information.
- **Stored** are only labels with a time (pill taken, talked today, emergency), never the conversation.
- The pitch-deck version of the live demo (`pitch/deck/livedemo`) can answer with Claude when the viewer allows it. It only sees the demo sentences typed or spoken in that page, never data from the real device.

## Aikido AI code analysis (29 November, later scan)

Aikido's AI code analysis found 16 grouped issues (33 single findings) that the rule-based scan did not see. We checked every finding against the code. Most were real, and they were worth it:

| Finding (Aikido) | Severity | What we did |
|---|---|---|
| Emergency classifier fails open on symptom-only sentences | High | New symptom check (`symptomVerdacht` in `lib/sprache.js`): "my arm is numb, my face is drooping" now starts the second check ("Do you need help?") instead of small talk |
| Demo OTP fallback bypasses family login | High | Simulated SMS code only for requests from the device itself |
| Queued offline emergency deleted at midnight | High | Day change keeps an open emergency (`lib/speicher.js`) |
| Speech dropped after a Gradium failure | High | Navia keeps listening with the on-device browser recognition right away |
| Unsafe deserialization and shared `/tmp` in model conversion | High | Only `safetensors` accepted, private temp folder, checksum written and verified |
| Shared `/tmp` paths and helpers in the video scripts | Medium, Low | All film scripts use a private folder in the user's home; effects load from the repository file |
| Logout kept the server session alive | Medium | Logout now deletes the session on the server |
| Strangers could burn the pending login code | Medium | Code check only with the cookie from the phone that requested it |
| Login revealed the registered number | Low | Same answer for every number; rate limit before the check |
| LAN clients could read live data and use the device API | Medium | In Wi-Fi mode other devices only get the family app |
| Reminder queue shared between test and real profile | Medium | Reminders and voice choice live in the profile's own data folder |
| Prompt injection could create reminders | Medium | Only on an explicit request ("remind me"), never in a turn with web search or news, the text must come from her own words, and Navia asks "Shall I remind you ...?" and saves only after her "yes" |
| "No, don't call" read as yes | Low | Explicit "don't call" wins in the answer to the second check |
| Live demo: negation and past tense applied to the whole sentence | Medium | Each clause is checked on its own |
| Microphone delegated to any local port in the pitch deck | Medium | Only `localhost:3333`, set as the iframe's allow list |
| Unbounded RSS download | Low | Feeds are read up to 2 MB |
| Speech sent to Gemini before the safety check, cloud ASR vs. privacy text | Medium | Gemini now waits for the local check; this document says exactly what leaves the device |
| Film capture used real provider keys | Low | Capture starts the server with `OHNE_SCHLUESSEL=ja` |
| "Don't call Anna" treated as a request to notify her | Low | Explicit negation stops the call request (`hilfeWunsch`) |
| Browser recognition could silently use the browser's online service | Medium | On the device first; the online service is now an explicit switch (`BROWSER_CLOUD`), documented here. Kept on for the demo |
| Two microphones could stay open in the pitch-deck demo | Medium | One recording at a time, everything closed on error |
| Oma-test guest link printed in the console | Medium | Written to a file only the user can read |
| Hanging up did not stop the browser voice | Low | Hang-up cancels speech |
| Login in demo mode answered differently per number | Low | Same answer for every number |

**Model integrity:** the model file comes from our own distil labs account over authenticated HTTPS (`distil slm download`). The SHA-256 of exactly the model we trained and measured is pinned in `tools/modell_holen.sh` and checked before Ollama loads it (`ea8767b2…c45f6`, the same digest Ollama shows for the running model).

**Third round (29 November, 13:40), the three open medium findings:**
- *Model supply chain* (`tools/modell_holen.sh`, `tools/gguf_bauen.sh`, `NAVIA STARTEN.bat`): nothing unverified is downloaded, extracted or converted unless a maintainer sets `NEUES_MODELL=ja`; if the pinned model is present, the script skips straight to Ollama. The base model is pinned to Hugging Face commit `c1899de2…47ca` instead of the moving name. The Windows start file only moves a model from Downloads and only registers it in Ollama when its SHA-256 matches the pinned digest. If the model's answer contains no known label, Navia no longer assumes small talk but falls back to the cautious keyword check.
- *Medication state* (`pitch/deck/livedemo/engine.js`, `lib/absicht.js`): postponement and negation are checked before "taken", including contractions (haven't, didn't) and past or hypothetical wording (last year, früher, vor Jahren, would, if). "I haven't taken my pill yet" and "Ich hab nicht genommen" now count as not yet, "I took it last year" as small talk.
- *Data leaving the browser* (`pitch/deck/livedemo`): the offline fallback demo no longer sends sentences or profile data to Claude; it answers with fixed sentences and checks safety with local rules only. The microphone helper closes the stream of an older or failed start, so no track stays open. Hanging up the demo call already cancels the browser voice (`public/js/anruf.js`).
