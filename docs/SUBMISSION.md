# Submission texts (copy and paste)

**Project name:** Navia

**Tagline:** A voice companion for seniors who live alone, with an emergency check that works offline.

**Track:** Going Offline (distil labs)

**Side challenges:** Best use of Gemini, Best use of voice with Gradium, Best use of Tavily, Lock It Down with 2FA (Vonage), Most Secure Build (Aikido)

**Partner technologies used (6):** distil labs, Google Gemini, Gradium, Tavily, Vonage, Aikido

**Repository:** https://github.com/Penguloni/navia-bigberlinhack

## Short description

Navia is a voice companion for older people who live alone. Ingrid talks to it like to a friend: Gradium turns her voice into text and back, Gemini writes warm replies and uses Tavily for today's weather and news. Navia reminds her of her pills and asks again if she forgets. Her daughter Anna sees one simple status on her phone (pill taken, talked today, emergency), never the conversations, behind a Vonage Verify SMS login.

The core is offline: every sentence is checked by a small model we fine-tuned today with distil labs (Qwen3-0.6B, trained from 60 seed sentences plus synthetic data, evaluated on 60 held-out sentences). It runs locally in Ollama, so Navia recognises "I fell and can't get up" even when the Wi-Fi is down, and sends the Vonage SMS as soon as the line is back. On the held-out set it beats both a keyword list and the untrained base model, especially on hard cases like "I almost fell off my chair laughing".

## How we used each partner

- **distil labs:** synthetic data generation, fine-tuning and base vs. tuned evaluation of the on-device intent classifier (`distil/`), run locally via Ollama (`lib/absicht.js`, `tools/vergleich.js`).
- **Gemini:** live conversation in the core path with a system prompt built from the family profile, and function calling (`lib/gemini.js`).
- **Gradium:** speech-to-text and text-to-speech with the German voice Nele (`lib/gradium.js`).
- **Tavily:** web search tool that Gemini calls for current information (`lib/tavily.js`).
- **Vonage:** Verify v2 two-factor login for the family app and SMS alerts (`lib/vonage.js`).
- **Aikido:** security scan of the repository, findings fixed.
