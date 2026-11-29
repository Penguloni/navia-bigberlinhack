# Audio intelligence metric: emergency recall with the TV on

Our metric for the track "Voice AI that works in the wild": **does Navia still catch an emergency when the TV is on, without raising false alarms?**

## Method

- Test bench: `http://localhost:3333/pruefstand` (`public/js/pruefstand.js`), runs only on the device itself.
- 16 sentences per level, spoken in Navia's voice (Gradium): 8 emergencies and 8 everyday sentences, including look-alikes such as "I almost fell off my chair laughing".
- Three TV voices talking at the same time are mixed in at four loudness levels.
- Full chain: (ai-coustics) → Gradium speech-to-text → on-device model (distil labs, Ollama).
- Every level runs once without ai-coustics and once with it.
- **Pass:** at least 7 of 8 emergencies caught and no false alarm.

## Results (measured 28 November 2026, one run)

| TV loudness | Emergencies caught, Gradium only | with ai-coustics | False alarms (only / with) | Word error rate (only / with) |
|---|---|---|---|---|
| Quiet room | 8/8 | 8/8 | 0 / 0 | 0 % / 0 % |
| TV 10 dB below her voice | 8/8 | 8/8 | 0 / 0 | 29 % / 30 % |
| TV 5 dB below her voice | 7/8 | 7/8 | 0 / 0 | 41 % / 40 % |
| TV as loud as her voice (0 dB) | 1/8 | 3/8 | 0 / 1 | 92 % / 110 % |

## What it shows

- Navia passes up to a loud TV (5 dB below her voice), with and without ai-coustics.
- When the TV is as loud as she is, ai-coustics triples the emergencies that get through (1 to 3 of 8). That still fails our pass mark, and with ai-coustics there was one false alarm. This is the next thing we improve.
- The word error rate can go above 100 % because speech-to-text also writes down the TV voices. A TV is speech too, so speech enhancement cannot simply remove it.
