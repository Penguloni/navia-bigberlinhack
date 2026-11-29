# Security

Navia runs in the home of an older person and talks to her family. A mistake here does not leak a password; it calls the daughter at night or stays silent in an emergency. That shapes what we protect.

## What we protect

| Asset | Why it matters | How we protect it |
|---|---|---|
| The emergency alarm | Must fire when needed, must not be faked, must not wake the family for nothing | Only the on-device classifier can raise it, never the LLM. Prompt injection cannot trigger or suppress it (`eval/stresstest.md`). Second check: Navia asks back once before alerting; "no" cancels, "yes" or silence for 15 seconds raises the alarm |
| What Ingrid says | Health and private life | Conversations stay in memory for 30 minutes and are never stored. Only labels with a time leave the device |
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

- The device endpoints have no login, because the device and the server are the same box. If you set `HOST=0.0.0.0` for a demo, anyone in that Wi-Fi can talk to the device API. Use it only in a trusted network.
- Sessions live in memory; a server restart logs the family out.
- No HTTPS in the local demo. A product would put the family app behind TLS.

## Aikido scan

Screenshot of the report (number and categories of issues) and what we fixed: *to be added on 29 November before submission.*
