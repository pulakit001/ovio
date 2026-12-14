#!/bin/bash
# Copies the speech model into the Android assets so the APK carries it.
# Run this once on a new machine before building an APK.
set -euo pipefail

HERE="$(cd "$(dirname "$0")/.." && pwd)"
ASSETS="$HERE/android/app/src/main/assets/models"
MODEL="sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"
MODEL_DIR="$ASSETS/$MODEL"

mkdir -p "$MODEL_DIR"

if [ ! -s "$ASSETS/silero_vad.onnx" ]; then
  echo "Downloading silero_vad.onnx"
  curl -sSL -o "$ASSETS/silero_vad.onnx" \
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx"
fi

if [ ! -s "$MODEL_DIR/encoder.int8.onnx" ]; then
  echo "Downloading the Parakeet model (about 490 MB compressed)"
  curl -sSL -o /tmp/parakeet.tar.bz2 \
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$MODEL.tar.bz2"
  tar xjf /tmp/parakeet.tar.bz2 -C /tmp
  for file in encoder.int8.onnx decoder.int8.onnx joiner.int8.onnx tokens.txt; do
    cp "/tmp/$MODEL/$file" "$MODEL_DIR/$file"
  done
fi

ls -l "$MODEL_DIR" "$ASSETS/silero_vad.onnx"
du -sh "$ASSETS"
echo "Model assets ready."
