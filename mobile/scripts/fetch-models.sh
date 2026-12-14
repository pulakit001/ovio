#!/usr/bin/env bash
# Downloads the two large model files that the APK bundles, plus checks the
# English model that is already in the repository.
#
# They are ~2 GB, so they are not committed. Put them where the Gradle build
# can merge them in:
#
#   scripts/fetch-models.sh /tmp/ovio-assets
#   cd android && OVIO_ASSET_DIR=/tmp/ovio-assets ./gradlew assembleDebug
#
# Without the argument the files go into app/src/main/assets/models/, which is
# what a plain `./gradlew assembleDebug` reads.
set -euo pipefail

TARGET="${1:-android/app/src/main/assets}"
ROOT="$TARGET/models"
WHISPER="$ROOT/sherpa-onnx-whisper-medium"
LLM="$ROOT/llm"

WHISPER_BASE="https://huggingface.co/csukuangfj/sherpa-onnx-whisper-medium/resolve/main"
GWEN_BASE="https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/main"

mkdir -p "$WHISPER" "$LLM"

fetch() { # url dest sha256
  local url="$1" dest="$2" sha="$3"
  if [ -f "$dest" ] && echo "$sha  $dest" | sha256sum -c --status -; then
    echo "ok   $(basename "$dest")"
    return
  fi
  echo "get  $(basename "$dest")"
  curl -fL --retry 3 -o "$dest.part" "$url"
  echo "$sha  $dest.part" | sha256sum -c --status - || {
    echo "checksum mismatch for $(basename "$dest")" >&2
    rm -f "$dest.part"
    exit 1
  }
  mv "$dest.part" "$dest"
}

fetch "$WHISPER_BASE/medium-encoder.int8.onnx" "$WHISPER/medium-encoder.int8.onnx" \
  1c54582b4d829de0089f6cb63bbbdb3bf7555398bacaf855fbecf1a84dfd193e
fetch "$WHISPER_BASE/medium-decoder.int8.onnx" "$WHISPER/medium-decoder.int8.onnx" \
  595d00a338a365a7bfa0ca7f296cabc639583bef770ab6130df90f49a6412747
fetch "$WHISPER_BASE/medium-tokens.txt" "$WHISPER/medium-tokens.txt" \
  b34b360dbb493e781e479794586d661700670d65564001f23024971d1f2fa126
fetch "$GWEN_BASE/Qwen3-0.6B-Q4_K_M.gguf" "$LLM/Qwen3-0.6B-Q4_K_M.gguf" \
  ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a

echo
echo "Models ready in $ROOT"
du -sh "$WHISPER" "$LLM"
