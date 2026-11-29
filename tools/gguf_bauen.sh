#!/usr/bin/env bash
# Wandelt den von distil labs trainierten LoRA-Adapter in ein Ollama-Modell um.
# Läuft im Codespace (Linux). Aufruf: bash tools/gguf_bauen.sh modell/<slm-id>
set -euo pipefail
ORDNER="${1:?Ordner mit model-adapter angeben}"
cd "$(dirname "$0")/.."
# Eigener, privater Arbeitsordner (nicht das gemeinsame /tmp, in das andere Nutzer schreiben könnten)
ARBEIT="$(mktemp -d)"
chmod 700 "$ARBEIT"
trap 'rm -rf "$ARBEIT"' EXIT

# Nur Gewichte im sicheren Format safetensors annehmen: .bin/.pt würden mit pickle geladen (fremder Code möglich)
if [ ! -f "$ORDNER/model-adapter/adapter_model.safetensors" ]; then
  echo "Abbruch: $ORDNER/model-adapter/adapter_model.safetensors fehlt (nur safetensors erlaubt)"; exit 1
fi
if find "$ORDNER" -name '*.bin' -o -name '*.pt' -o -name '*.pth' -o -name '*.pkl' | grep -q .; then
  echo "Abbruch: im Modellordner liegen pickle-Dateien (.bin/.pt/.pth/.pkl). Bitte nur safetensors."; exit 1
fi

# 1. llama.cpp holen (nur die Umwandlungs-Skripte), in den privaten Ordner
git clone -q --depth 1 https://github.com/ggml-org/llama.cpp "$ARBEIT/llama.cpp"
pip install -q --upgrade pip >/dev/null
pip install -q torch --index-url https://download.pytorch.org/whl/cpu
pip install -q transformers peft safetensors sentencepiece "gguf>=0.10" numpy pyyaml

# 2. Adapter mit dem Basismodell verschmelzen (ein vollständiges Modell)
python3 - "$ORDNER" "$ARBEIT/navia-merged" <<'PY'
import sys, yaml, os
from transformers import AutoModelForCausalLM, AutoTokenizer
from peft import PeftModel
ordner, ziel = sys.argv[1], sys.argv[2]
basis = "Qwen/Qwen3-0.6B"
cfg = os.path.join(ordner, "config.yaml")
if os.path.exists(cfg):
    name = yaml.safe_load(open(cfg))["base"]["student_model_name"]
    basis = {"Qwen3-0.6B": "Qwen/Qwen3-0.6B", "Qwen3-1.7B": "Qwen/Qwen3-1.7B"}.get(name, basis)
print("Basismodell:", basis)
# Basismodell auf einen festen Commit gepinnt (nicht der wandernde Name): genau die Version, mit der trainiert wurde
REVISION = {"Qwen/Qwen3-0.6B": "c1899de289a04d12100db370d81485cdf75e47ca"}
if basis not in REVISION:
    sys.exit("Abbruch: für " + basis + " ist kein fester Commit hinterlegt")
modell = AutoModelForCausalLM.from_pretrained(basis, revision=REVISION[basis], torch_dtype="auto", use_safetensors=True)
modell = PeftModel.from_pretrained(modell, os.path.join(ordner, "model-adapter")).merge_and_unload()
tok = AutoTokenizer.from_pretrained(basis, revision=REVISION[basis])
modell.save_pretrained(ziel, safe_serialization=True)
tok.save_pretrained(ziel)
print("verschmolzen")
PY

# 3. In GGUF umwandeln (8 Bit, gute Qualität, ca. 650 MB)
python3 "$ARBEIT/llama.cpp/convert_hf_to_gguf.py" "$ARBEIT/navia-merged" --outtype q8_0 --outfile modell/navia-sicherheit.gguf
# Prüfsumme festhalten: modell_holen.sh vergleicht sie später
sha256sum modell/navia-sicherheit.gguf > modell/navia-sicherheit.gguf.sha256
ls -lh modell/navia-sicherheit.gguf
echo "Fertig: modell/navia-sicherheit.gguf"
