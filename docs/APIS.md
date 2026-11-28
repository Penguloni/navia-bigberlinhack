# APIs, frameworks and tools

Everything Navia calls, where, and why. All calls go from the Node server (`server.js`), never from the browser, so no key ever reaches a web page.

## distil labs (track: Going Offline)

- **What:** platform to fine-tune a small language model from a task description and a few examples.
- **How we use it:** `distil` CLI in a GitHub Codespace (Linux). Upload `distil/` (config, job description, 60 seed rows, 60 held-out test rows) as a Dataset, generate synthetic training rows with the teacher, train the student, read `base_model_performance` vs `tuned_model_performance`, download the LoRA adapter.
- **Student / teacher:** `Qwen3-0.6B` / `zai.glm-5.3-flash-low-thinking`, judge `zai.glm-5.3-low-thinking`.
- **Files:** `distil/config.yaml`, `distil/job_description.json`, `distil/train.jsonl`, `distil/test.jsonl`, steps in `distil/README.md`.

## Ollama (local inference)

- **Endpoint:** `POST http://127.0.0.1:11434/api/chat` with the same system prompt the model was trained with, `temperature: 0`, `think: false`.
- **Code:** `lib/absicht.js` (`frageOllama`). Fallback without Ollama: keyword list (`stichwortRegeln`).

## Google Gemini

- **Endpoint:** `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`, header `x-goog-api-key`.
- **Model:** `GEMINI_MODELL` (default `gemini-3.5-flash`), falls back to `gemini-flash-latest` and `gemini-2.5-flash` on 404.
- **Features:** `systemInstruction` built from the family profile (name, memories, hobbies, taboo topic, today's pill status, family conversation prompt); function calling with one tool, `websuche`, answered by Tavily. Model turns are passed back unchanged so Gemini 3 thought signatures stay valid.
- **Code:** `lib/gemini.js`.

## Gradium

- **Speech-to-text:** `POST https://api.gradium.ai/api/speech/asr?json_config={"language":"de"}`, raw WAV body (16 kHz mono, recorded and converted in the browser by `public/js/aufnahme.js`), NDJSON response.
- **Text-to-speech:** `POST https://api.gradium.ai/api/speech/tts` with `{ text, voice_id, output_format: "wav", only_audio: true }`.
- **Voice:** `GRADIUM_STIMME`, or picked automatically from `GET /api/voices/?include_catalog=true&locale=de-de&gender=female`.
- **Auth:** header `x-api-key`. **Code:** `lib/gradium.js`.
- Fallback without Gradium or offline: the browser's own speech synthesis.

## Tavily

- **Endpoint:** `POST https://api.tavily.com/search` with `{ query, search_depth: "basic", max_results: 3, include_answer: "basic" }`, header `Authorization: Bearer`.
- **Use:** only when Gemini decides to call `websuche` (weather, news, football).
- **Code:** `lib/tavily.js`.

## Vonage

- **Emergency and pill SMS:** `POST https://rest.nexmo.com/sms/json` (SMS API, `type: unicode`).
- **2FA login for the family app:** Verify v2 with Basic auth. `POST https://api.nexmo.com/v2/verify` with `{ brand: "Navia", workflow: [{ channel: "sms", to }] }`, then `POST /v2/verify/{request_id}` with `{ code }`.
- **Abuse protection:** only the registered family number can get a code, 3 requests per 10 minutes, 3 wrong codes per request.
- **Code:** `lib/vonage.js`, routes `/api/login/*` in `server.js`.

## Aikido

- Repository connected in the Aikido dashboard, scan results and fixes documented in the README.

## Frameworks

- **Node.js** built-ins only (`http`, `fs`, `crypto`, global `fetch`). No npm dependencies.
- **Browser:** plain HTML, CSS and JavaScript. `MediaRecorder` + `OfflineAudioContext` for WAV recording, `EventSource` for live status, `speechSynthesis` as offline voice.
- **Font:** Bricolage Grotesque (OFL).
