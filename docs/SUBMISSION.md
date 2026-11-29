# Submission texts (copy and paste)

Checked against the official Hackathon Manual (techeurope.notion.site/bigberlinhack) on 28 November 2026, 22:00.

**Project name:** Navia

**Tagline:** A voice companion for seniors who live alone. It still hears Ingrid with the TV on, and it still spots an emergency when the Wi-Fi is down.

**Track:** telli & ai-coustics: Voice AI that works in the wild

**Side challenges:** Gradium (Best use of Gradium), Aikido (Most Secure Build), Entire (Best use of Entire): every agent commit is linked to its session. Overview: https://entire.com/gh/Penguloni/navia-bigberlinhack (the manual's `/overview` path returns 404 on Entire today), sessions: https://entire.com/gh/Penguloni/navia-bigberlinhack/sessions

**Partner technologies used (counted, min. 3):** Google DeepMind (Gemini), Gradium, Tavily
Also used: Entire and Aikido (partners, but not counted toward the 3 by the manual), ai-coustics SDK (track requirement), distil labs (fine-tuning), Vonage (SMS, 2FA), Ollama.

**Repository:** https://github.com/Penguloni/navia-bigberlinhack

## Short description (as submitted in the form)

Navia is a voice companion for older people who live alone, and it keeps working in a real living room: TV on, kettle boiling, Wi-Fi down.

Ingrid presses one button and talks. ai-coustics cleans her voice from TV noise, Gradium turns it into text and back (streaming, about 2 s from her last word to Navia's voice), Gemini answers warmly and uses Tavily for today's weather and news. Navia reminds her of her pills and texts her daughter Anna if she forgets. Anna sees one simple status on her phone, never the conversations.

Most companions on the market are companions, not safety systems. Navia also listens for the one sentence that matters: a small model we fine-tuned at the hackathon (Qwen3-0.6B via distil labs) checks every sentence on the device in about 130 ms, offline. On 144 unseen sentences it catches 35 of 36 emergencies with zero false alarms (keyword list: 12 missed, 11 false alarms). Before it alerts the family, Navia asks once ("Do you need help?"), so a dropped glass or a loud TV does not wake Anna for nothing; symptoms like "my arm is numb" trigger that check too.

Audio intelligence metric (telli & ai-coustics): emergency recall with TV voices in the room at four loudness levels, plus false alarms and word error rate. 8 of 8 with the TV on; when the TV is as loud as her voice, ai-coustics triples the hits (1 of 8 to 3 of 8). Test bench and numbers: eval/pruefstand.md.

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
- [x] Repo public, no keys, no model weights, no personal data (history scanned 29 Nov, 11:15)
- [ ] Form: forms.techeurope.io/bbh-submission, tick Gradium and Aikido
