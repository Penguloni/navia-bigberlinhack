# distil labs: training the on-device intent model

Navia checks every sentence Ingrid says with a small local model. This folder holds everything we uploaded to distil labs, and the run log of what we did.

## Files

| File | What |
|---|---|
| `job_description.json` | The task (system prompt with the four labels, German and English), the judge rubric and the instructions for synthetic data |
| `config.yaml` | Student `Qwen3-0.6B`, teacher `zai.glm-5.3-flash-low-thinking`, judge `zai.glm-5.3-low-thinking`, target 2,500 synthetic rows, mutators for label, language (German:English 2:1) and difficulty |
| `train.jsonl` | 240 seed sentences in German and English |
| `test.jsonl` | 144 held-out sentences, 36 per label, never used for training |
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

- 28.11.2026: synthetic data generated from `train.jsonl`, student trained (SLM `0a39653f-587b-49bf-8cb0-3e35bee0e0e9`).
- distil labs evaluation on the held-out set: base model 25.69 %, tuned model 95.83 % (LLM-as-a-Judge).
- Downloaded, merged and converted to GGUF with `tools/modell_holen.sh`, loaded into Ollama as `navia-sicherheit`.
- Local check with `eval/vergleich.js`: 138/144 correct, 1 of 36 emergencies missed, 0 false alarms (`eval/ergebnisse.md`).
