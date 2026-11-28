#!/usr/bin/env bash
# Ganze distil-Kette nacheinander (Gratis-Konto: immer nur ein Job gleichzeitig).
# Aufruf: bash distil/pipeline.sh <dataset-id> [teacher-eval-id]
# Ergebnis-IDs und Zahlen landen in distil/lauf.txt
set -u
D="$1"; TE="${2:-}"
LOG=distil/lauf.txt
log() { echo "$(date '+%H:%M') $*" | tee -a "$LOG"; }

warte() { # warte <gruppe> <id>
  while true; do
    s=$(distil "$1" status --output json "$2" 2>/dev/null | jq -r '.status // empty')
    case "$s" in
      JOB_SUCCESS) log "$1 $2 fertig"; return 0 ;;
      JOB_FAILURE|JOB_STOPPED) log "$1 $2 FEHLER: $s"; distil "$1" logs --output json "$2" | jq -r .logs | tail -30; return 1 ;;
    esac
    sleep 30
  done
}

# 1. Lehrer-Bewertung (prüft, ob die Aufgabe klar beschrieben ist)
if [ -n "$TE" ]; then
  warte teacher-evaluation "$TE" && log "Lehrer: $(distil teacher-evaluation metrics --output json "$TE" | jq -c .teacher_performance)"
fi

# 2. Synthetische Trainingsdaten
D2=$(distil dataset generate-synthetic-data-train --output json "$D" | jq -r .id)
log "Synthetische Daten gestartet: $D2"
warte dataset "$D2" || exit 1
distil dataset logs --output json "$D2" | jq -r .logs | grep -iE "accepted|generated|dropped|rows" | tail -5 | tee -a "$LOG"

# 3. Training
distil slm create-from-dataset --dry-run "$D2" | tee -a "$LOG"
SLM=$(distil slm create-from-dataset --output json "$D2" | jq -r .id)
log "Training gestartet: $SLM  (https://app.distillabs.ai/slms/$SLM)"
warte slm "$SLM" || exit 1

# 4. Ergebnis: Basismodell gegen trainiertes Modell auf den Testsätzen
log "Ergebnis: $(distil slm metrics --output json "$SLM" | jq -c '{base: .base_model_performance, tuned: .tuned_model_performance}')"

# 5. Herunterladen
mkdir -p "modell/$SLM"
distil slm download --destination "modell/$SLM" "$SLM" && tar -xf "modell/$SLM/model.tar" -C "modell/$SLM"
distil slm download-predictions --file-name "modell/$SLM/predictions.jsonl" "$SLM" || true
log "Heruntergeladen nach modell/$SLM"
