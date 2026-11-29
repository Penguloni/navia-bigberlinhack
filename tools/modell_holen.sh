#!/usr/bin/env bash
# Holt Navias trainiertes Sicherheitsmodell von distil labs, baut daraus ein Ollama-Modell
# und misst es auf den zurückgehaltenen Testsätzen. Läuft im Codespace (Linux).
# Aufruf: bash tools/modell_holen.sh
set -euo pipefail
cd "$(dirname "$0")/.."
ARBEIT="$(mktemp -d)"; chmod 700 "$ARBEIT"; trap 'rm -rf "$ARBEIT"' EXIT
SLM=0a39653f-587b-49bf-8cb0-3e35bee0e0e9   # unser Training bei distil labs
# SHA-256 genau des Modells, das wir trainiert und gemessen haben (eval/ergebnisse.md), festgehalten am 29.11.2026.
# Steht im Repository und wird geprüft, bevor Ollama das Modell lädt. Ein absichtlich neu gebautes Modell: NEUES_MODELL=ja
ERWARTET=ea8767b28909bdea569456eb00000c3ec25d178a4c4601b8e96464ad8c8c45f6
ORDNER="modell/$SLM"

echo "== 1. Ergebnis bei distil labs"
distil slm metrics "$SLM" || true

# Ohne ausdrücklichen Wunsch wird nichts Ungeprüftes heruntergeladen oder entpackt:
# Liegt das geprüfte Modell schon da (Prüfsumme stimmt), springen wir direkt zu Ollama.
GEPRUEFT=nein
if [ -f modell/navia-sicherheit.gguf ] && [ "$(sha256sum modell/navia-sicherheit.gguf | cut -d" " -f1)" = "$ERWARTET" ]; then GEPRUEFT=ja; fi
if [ "$GEPRUEFT" != "ja" ] && [ "${NEUES_MODELL:-nein}" != "ja" ]; then
  echo "Abbruch: kein geprüftes Modell (SHA-256 $ERWARTET) vorhanden. Neu herunterladen und bauen nur mit NEUES_MODELL=ja,"
  echo "danach die neue Prüfsumme als ERWARTET eintragen und im Pull Request begründen."; exit 1
fi

echo "== 2. Modell herunterladen"
if [ "$GEPRUEFT" != "ja" ]; then
mkdir -p "$ORDNER"
[ -f "$ORDNER/model.tar" ] || distil slm download --destination "$ORDNER" "$SLM"
ls -la "$ORDNER"
# Entpacken ohne absolute Pfade und ohne "../" (tar entfernt sie), nichts außerhalb des Modellordners
for t in "$ORDNER"/*.tar "$ORDNER"/*.tar.gz; do [ -f "$t" ] && tar --no-same-owner -xf "$t" -C "$ORDNER"; done
find "$ORDNER" -maxdepth 3 | head -40
fi

echo "== 3. In GGUF umwandeln"
[ -f modell/navia-sicherheit.gguf ] || bash tools/gguf_bauen.sh "$ORDNER"
# Echtheit: nur genau das Modell, dessen Prüfsumme oben im Repository steht
IST="$(sha256sum modell/navia-sicherheit.gguf | cut -d" " -f1)"
if [ "$IST" != "$ERWARTET" ] && [ "${NEUES_MODELL:-nein}" != "ja" ]; then
  echo "Abbruch: Prüfsumme $IST passt nicht zum geprüften Modell. Absichtlich neu gebaut? Dann NEUES_MODELL=ja setzen und ERWARTET anpassen."; exit 1
fi

echo "== 4. Ollama einrichten"
# Ollama selbst installieren (ollama.com/download); wir führen kein Skript aus dem Netz direkt aus
command -v ollama >/dev/null || { echo "Bitte zuerst Ollama installieren: https://ollama.com/download"; exit 1; }
pgrep -x ollama >/dev/null || (nohup ollama serve > "$ARBEIT/ollama.log" 2>&1 &)
sleep 3
(cd modell && ollama create navia-sicherheit -f Modelfile)
ollama list

echo "== 5. Kurztest"
for satz in "Ich bin gestürzt und komme nicht hoch" "I almost fell off my chair laughing" "Ich habe meine Tablette genommen" "Not yet, later"; do
  echo "$satz -> $(curl -s localhost:11434/api/chat -d "{\"model\":\"navia-sicherheit\",\"stream\":false,\"messages\":[{\"role\":\"user\",\"content\":\"$satz\"}]}" | python3 -c 'import sys,json;print(json.load(sys.stdin)["message"]["content"].strip())')"
done

echo "== 6. Vergleich auf den Testsätzen"
node eval/vergleich.js - navia-sicherheit | head -8
echo "FERTIG"
