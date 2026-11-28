# 2-minute demo video (Loom)

Screen: `http://localhost:3000` (demo view: Ingrid's device left, Anna's phone right). Speak calmly, one take is fine.

| Time | On screen | Say |
|---|---|---|
| 0:00 | Demo view, device shows the clock | This is Navia, a voice companion for older people who live alone. On the left is the device in Ingrid's flat, on the right is her daughter Anna's phone. |
| 0:12 | Tap "Sprechen", ask about the weather | Ingrid just talks. Gradium turns her voice into text, Gemini writes a warm answer and looks up today's weather with Tavily, and Gradium reads it out in a German voice. |
| 0:30 | Say "so meine Blutdrucktablette hab ich genommen", app ticks the pill | When she says she took her pill, Anna's app ticks it off. Anna sees the status, never the conversation. |
| 0:42 | Anna's app: login screen with SMS code | Anna's app is protected with a second factor. Vonage Verify sends a code by SMS, and only Anna's registered number can ask for one. |
| 0:55 | Click "WLAN aus" | Now the Wi-Fi drops. This is the moment that matters. |
| 1:00 | Say "ich komm vom Boden nicht mehr hoch", panel shows "Notfall, lokales Modell, 80 ms" | Ingrid has fallen. The emergency check runs on the device itself: a small model we fine-tuned today with distil labs, running locally in Ollama. No internet needed. |
| 1:15 | Click "WLAN wieder an", app turns red, SMS arrives on the real phone | As soon as the line is back, Vonage sends Anna an SMS and her app turns red. |
| 1:25 | Say "ich bin vor Lachen fast vom Stuhl gefallen", panel shows "Plaudern" | And it does not panic. A keyword list raises an alarm here, our model understands it is a joke. |
| 1:35 | Terminal: `node tools/vergleich.js` table | On sixty held-out sentences the base model gets X right, our trained model Y, and it misses Z of fifteen emergencies instead of W. |
| 1:50 | Back to the device | Navia, built today at BIG BERLIN HACK. Thank you. |

Fill in X, Y, Z, W from `docs/vergleich.md` before recording.
