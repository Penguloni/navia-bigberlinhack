# Submission texts (copy and paste)

**Project name:** Navia

**Tagline:** A voice companion for seniors who live alone, with an emergency check that works offline.

**Track:** Going Offline (distil labs)

**Side challenges:** Best use of Gemini, Best use of voice with Gradium, Best use of Tavily, Lock It Down with 2FA (Vonage), Most Secure Build (Aikido)

**Partner technologies used (6):** distil labs, Google Gemini, Gradium, Tavily, Vonage, Aikido

**Repository:** https://github.com/Penguloni/navia-bigberlinhack

## Short description

Navia is a voice companion for older people who live alone. Ingrid talks to it like to a friend: Gradium turns her voice into text and back, Gemini writes warm replies and uses Tavily for today's weather and news. Navia reminds her of her pills and asks again if she forgets. Her daughter Anna sees one simple status on her phone (pill taken, talked today, emergency), never the conversations, behind a Vonage Verify SMS login.

The core is offline: every sentence is checked by a small model we fine-tuned today with distil labs (Qwen3-0.6B, 240 seed sentences in German and English plus synthetic data). It runs locally in Ollama, so Navia recognises "I fell and can't get up" even when the Wi-Fi is down, and calls Anna as soon as the line is back. On 144 held-out sentences it gets 96 % right and misses 1 of 36 emergencies with no false alarms. The untrained base model scores 26 %, a keyword list 67 % with 12 missed emergencies and 11 false alarms. Hard cases like "I almost fell off my chair laughing" no longer raise an alarm.

## How we used each partner

- **distil labs:** synthetic data generation, fine-tuning and base vs. tuned evaluation of the on-device intent classifier (`distil/`), run locally via Ollama (`lib/absicht.js`, `eval/vergleich.js`, results in `eval/ergebnisse.md`).
- **Gemini:** live conversation in the core path with a system prompt built from the family profile, and function calling (`lib/gemini.js`).
- **Gradium:** speech-to-text and text-to-speech with the voices Nele (German) and Everly (English) (`lib/gradium.js`).
- **Tavily:** web search tool that Gemini calls for current information (`lib/tavily.js`).
- **Vonage:** Voice API call to Anna in an emergency, SMS alerts and Verify v2 two-factor login for the family app (`lib/vonage.js`).
- **Aikido:** security scan of the repository, findings fixed.
