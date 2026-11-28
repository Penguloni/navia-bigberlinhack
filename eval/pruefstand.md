# Audio intelligence metric: emergency recall with the TV on

**Status: not measured yet.** Fill in after running `http://localhost:3333/pruefstand` with Gradium credit and `AIC_SDK_LICENSE` set. Do not enter numbers that were not measured.

## Method

- 16 sentences spoken in Navia's voice (emergencies and look-alikes such as "I almost fell off my chair laughing").
- TV chatter mixed in at four loudness levels.
- Full chain: (ai-coustics) → Gradium speech-to-text → on-device model.
- Each run once without ai-coustics (`roh=1`) and once with it.

## Results

| TV loudness | Emergency recall without ai-coustics | with ai-coustics | False alarms without / with | Word error rate without / with |
|---|---|---|---|---|
| quiet | | | | |
| normal | | | | |
| loud | | | | |
| very loud | | | | |

Pass criterion we set ourselves: at "normal" TV loudness no emergency is missed and there is no false alarm.
