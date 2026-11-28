# distil labs: training the on-device intent model

Navia checks every sentence Ingrid says with a small local model. This folder holds everything we uploaded to distil labs, and the run log of what we did.

## Files

| File | What |
|---|---|
| `job_description.json` | The task (German system prompt with the four labels), the judge rubric and the instructions for synthetic data |
| `config.yaml` | Student `Qwen3-0.6B`, teacher `zai.glm-5.3-flash-low-thinking`, judge `zai.glm-5.3-low-thinking`, 2,000 synthetic rows, one mutator over the labels and one for hard cases |
| `train.jsonl` | 60 hand-written seed sentences, 15 per label |
| `test.jsonl` | 60 held-out sentences, 15 per label, never used for training |
| `daten_bauen.py` | Writes both JSONL files and checks that no sentence is in both |

## Steps (run in a Linux shell, we used a GitHub Codespace)

```bash
curl -fsSL https://cli-assets.distillabs.ai/install.sh | sh
distil auth

distil dataset create --data distil                       # upload seed + test rows
distil dataset generate-synthetic-data-train --dry-run <dataset-id>
distil dataset generate-synthetic-data-train <dataset-id> # teacher writes training rows
distil teacher-evaluation create-from-dataset <dataset-id-2>
distil slm create-from-dataset --dry-run <dataset-id-2>
distil slm create-from-dataset <dataset-id-2>             # train the student
distil slm metrics <slm-id>                               # base vs tuned on the held-out test set
distil slm download --destination modell <slm-id>         # LoRA adapter
```

Then the adapter is converted to GGUF and loaded into Ollama on the laptop (see `modell/README.md`).

## Run log

Filled in during the hackathon.
