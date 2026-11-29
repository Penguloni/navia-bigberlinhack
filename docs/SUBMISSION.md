# Submission texts (copy and paste)

Checked against the official event page of this weekend on hackathons.techeurope.io (participant dashboard, tabs "Competition" and "Updates") on 29 November 2026, 12:05. The Notion manual techeurope.notion.site/bigberlinhack describes the April 2026 edition and does not apply; the old form forms.techeurope.io/bbh-submission belongs to it.

**Where to submit:** hackathons.techeurope.io, "Go to your event", "Submit project". One submission per team, editable until Sunday 14:00.

**Project name:** Navia

**Tagline:** A voice companion for seniors who live alone. Its emergency check is a small model we trained with distil labs, and it runs on the device without internet.

**Track:** Going Offline (distil labs)

**Side challenges:** Best use of voice with Gradium; Lock It Down with 2FA (Vonage); Most Secure Build (Aikido); Best use of Gemini (Google DeepMind); Best use of Tavily.

**Partner technologies used (rule: min. 4, in the distil labs track 1):** distil labs, Google DeepMind (Gemini), Gradium, Tavily, Vonage, Aikido.
Also used: ai-coustics SDK (voice focus against TV noise), Ollama (runs the model on the device), Entire (agent session history).

**Repository:** https://github.com/Penguloni/navia-bigberlinhack

**Demo video:** https://youtu.be/acb9Qy6Lzxs

## Short description (for the form)

Navia is a voice companion for older people who live alone, and a safety net that keeps working when the Wi-Fi is down.

Ingrid presses one button and talks. Every sentence first goes through a small model we fine-tuned at the hackathon with distil labs (Qwen3-0.6B, served locally by Ollama, about 130 ms per sentence on the laptop, no internet). It decides: emergency, pill taken, not yet, or small talk. On 144 held-out sentences that were never used for training, the untrained base model gets 25.7 % right and our trained model 95.8 % (distil labs evaluation). Our own local run: 138 of 144 correct, 35 of 36 emergencies caught, 0 false alarms (a keyword list misses 12 and raises 11 false alarms). Before it alerts the family, Navia asks once ("Do you need help?"), and symptoms like "my arm is numb" trigger that check too.

Around the model: Gradium turns her voice into text and back (about 2 s from her last word to Navia's voice), Gemini answers warmly and calls Tavily for today's weather and news, ai-coustics keeps her voice clear with the TV on, and Vonage texts her daughter Anna in an emergency and protects Anna's app with a one-time SMS code. Anna sees one simple status (pill taken, talked today, emergency), never the conversations.

## Going Offline: what the track asks and where we show it

| The track asks | Navia |
|---|---|
| Train a small model with distil labs | `distil/`: task description, 240 seed sentences, config (student Qwen3-0.6B), run log, SLM `0a39653f-587b-49bf-8cb0-3e35bee0e0e9` |
| Run it on your own laptop | GGUF, 8 bit, served by Ollama as `navia-sicherheit`; the server preloads it; SHA-256 pinned in `tools/modell_holen.sh` |
| Show base model vs trained model on held-out examples | 25.7 % vs 95.8 % (distil labs, LLM as a judge); local check 138/144, every wrong answer listed in `eval/ergebnisse.md` |
| Working demo | Wi-Fi off, Ingrid says "I fell and I can't get up": the model flags it on the device in about 130 ms, Navia answers in her own cached voice and points to the alarm button, and the moment the Wi-Fi is back Anna gets the alert |
| Real-world usefulness | Companions for older people talk, but they do not hear an emergency. Navia is built for the sentence "I'm hurt" said to the companion instead of an alarm button |

Not measured yet: a large cloud model on the same 144 sentences.

## How we used each partner

- **distil labs:** synthetic training data from our seed sentences, fine-tuning of Qwen3-0.6B, evaluation base vs trained (`distil/`, `modell/`, `eval/vergleich.js`).
- **Gemini (Best use of Gemini):** the live conversation in the core path: system prompt from the family profile, function calling for web search and reminders, Flash-Lite for small talk, Flash for knowledge questions (`lib/gemini.js`, `eval/latenz.md`). Gemini only sees a sentence after the on-device check.
- **Gradium (Best use of voice):** live speech-to-text with end-of-turn detection, keyword hints from the family profile, streaming text-to-speech that starts while Gemini is still thinking, cached fixed sentences so Navia keeps her real voice offline (`lib/gradium.js`).
- **Tavily (Best use of Tavily):** web search tool that Gemini calls for current information such as weather and news (`lib/tavily.js`).
- **Vonage (Lock It Down with 2FA):** Anna opens the family app only with a one-time code that Vonage Verify v2 sends to the phone number in the family profile; same answer for every number, rate limit, code bound to the browser that asked for it (`lib/vonage.js`, `server.js`). Vonage SMS also sends the emergency text to Anna.
- **Aikido (Most Secure Build):** repository scan plus AI code analysis, every finding and fix in [`docs/SECURITY.md`](SECURITY.md).
- **ai-coustics:** Quail voice focus model on every audio chunk before speech-to-text (`lib/aicoustics.js`); noise test in [`eval/pruefstand.md`](../eval/pruefstand.md).

## Checklist before 14:00

- [x] README: setup, every API and tool, technical documentation, results
- [x] Demo video, unlisted on YouTube, link in the README
- [x] Aikido: findings fixed and documented (`docs/SECURITY.md`)
- [x] Repo public, no keys, no model weights, no personal data
- [ ] Submit on hackathons.techeurope.io ("Submit project"), track Going Offline, side challenges as above
