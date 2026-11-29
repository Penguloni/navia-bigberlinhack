# Submission texts (copy and paste)

Checked against the official Hackathon Manual (techeurope.notion.site/bigberlinhack) on 28 November 2026, 22:00.

**Project name:** Navia

**Tagline:** A voice companion for seniors who live alone. It still hears Ingrid with the TV on, and it still spots an emergency when the Wi-Fi is down.

**Track:** telli & ai-coustics: Voice AI that works in the wild

**Side challenges:** Gradium (Best use of Gradium), Aikido (Most Secure Build), Entire (Best use of Entire): every agent commit is linked to its session. Overview: https://entire.com/gh/Penguloni/navia-bigberlinhack (the manual's `/overview` path returns 404 on Entire today), sessions: https://entire.com/gh/Penguloni/navia-bigberlinhack/sessions

**Partner technologies used (counted, min. 3):** Google DeepMind (Gemini), Gradium, Tavily
Also used: Entire and Aikido (partners, but not counted toward the 3 by the manual), ai-coustics SDK (track requirement), distil labs (fine-tuning), Vonage (SMS, 2FA), Ollama.

**Repository:** https://github.com/Penguloni/navia-bigberlinhack

## Short description

Navia is a voice companion for older people who live alone. Ingrid talks to it like to a friend: ai-coustics cleans her voice from TV and kitchen noise, Gradium turns it into text and back, and Gemini writes warm replies, using Tavily for today's weather and news. Navia reminds her of her medication and asks again if she forgets. Her daughter Anna sees one simple status on her phone (medication taken, talked today, emergency), never the conversations, behind a two-factor SMS login.

Every sentence is also checked on the device by a small model we fine-tuned at the hackathon (Qwen3-0.6B via distil labs, German and English). It runs locally in Ollama, so Navia recognises "I fell and can't get up" even without internet and calls Anna as soon as the line is back. On 144 held-out sentences it gets 96 % right and misses 1 of 36 emergencies with no false alarms; a keyword list gets 67 % with 12 missed emergencies and 11 false alarms.

## Our audio intelligence metric (track)

**Emergency recall with the TV on:** share of spoken emergency sentences that still trigger the alarm when TV chatter is mixed in at four loudness levels, plus false alarms and word error rate. Test bench: `/pruefstand`, full chain (ai-coustics, Gradium, on-device model). Results: [`eval/pruefstand.md`](../eval/pruefstand.md) (measured with and without ai-coustics).

## How we used each partner

- **Gemini:** live conversation with a system prompt built from the family profile, function calling for web search and reminders; Flash-Lite for small talk, Flash for knowledge questions (`lib/gemini.js`, `eval/latenz.md`).
- **Gradium:** live speech-to-text with end-of-turn detection, keyword hints from the family profile, streaming text-to-speech that starts while Gemini is still thinking, cached fixed sentences so Navia keeps her real voice offline (`lib/gradium.js`).
- **Tavily:** web search tool that Gemini calls for current information (`lib/tavily.js`).
- **ai-coustics:** Quail voice focus model on every audio chunk before speech-to-text (`lib/aicoustics.js`).
- **Aikido:** repository scan, screenshot and fixes in [`docs/SECURITY.md`](SECURITY.md).

## Checklist before 14:00

- [x] `eval/pruefstand.md` filled with real numbers (with and without ai-coustics)
- [x] README: setup, every API and tool, technical documentation, results
- [x] Demo video (1:46): explanation plus walkthrough of the key features
- [x] Video uploaded (unlisted YouTube: https://youtu.be/acb9Qy6Lzxs), link in the README
- [x] Aikido scan: 9 findings, all fixed, rescan 0 open (`docs/SECURITY.md`, `docs/aikido-scan.jpg`)
- [ ] Repo public, fonts and model weights not included (see `.gitignore`)
- [ ] Form: forms.techeurope.io/bbh-submission, tick Gradium and Aikido
