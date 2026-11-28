#!/usr/bin/env bash
# Wandelt den von distil labs trainierten LoRA-Adapter in ein Ollama-Modell um.
# Läuft im Codespace (Linux). Aufruf: bash tools/gguf_bauen.sh modell/<slm-id>
set -e
ORDNER="${1:?Ordner mit model-adapter angeben}"
cd "$(dirname "$0")/.."

# 1. llama.cpp holen (nur die Umwandlungs-Skripte)
[ -d /tmp/llama.cpp ] || git clone -q --depth 1 https://github.com/ggml-org/llama.cpp /tmp/llama.cpp
pip install -q --upgrade pip >/dev/null
pip install -q torch --index-url https://download.pytorch.org/whl/cpu
pip install -q transformers peft safetensors sentencepiece "gguf>=0.10" numpy pyyaml

# 2. Adapter mit dem Basismodell verschmelzen (ein vollständiges Modell)
python3 - "$ORDNER" <<'PY'
import sys, yaml, os
from transformers import AutoModelForCausalLM, AutoTokenizer
from peft import PeftModel
ordner = sys.argv[1]
basis = "Qwen/Qwen3-0.6B"
cfg = os.path.join(ordner, "config.yaml")
if os.path.exists(cfg):
    name = yaml.safe_load(open(cfg))["base"]["student_model_name"]
    basis = {"Qwen3-0.6B": "Qwen/Qwen3-0.6B", "Qwen3-1.7B": "Qwen/Qwen3-1.7B"}.get(name, basis)
print("Basismodell:", basis)
modell = AutoModelForCausalLM.from_pretrained(basis, torch_dtype="auto")
modell = PeftModel.from_pretrained(modell, os.path.join(ordner, "model-adapter")).merge_and_unload()
tok = AutoTokenizer.from_pretrained(basis)
modell.save_pretrained("/tmp/navia-merged")
tok.save_pretrained("/tmp/navia-merged")
print("verschmolzen")
PY

# 3. In GGUF umwandeln (8 Bit, gute Qualität, ca. 650 MB)
python3 /tmp/llama.cpp/convert_hf_to_gguf.py /tmp/navia-merged --outtype q8_0 --outfile modell/navia-sicherheit.gguf
ls -lh modell/navia-sicherheit.gguf
echo "Fertig: modell/navia-sicherheit.gguf"
