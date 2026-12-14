#!/bin/bash
# Proves the model inside a built APK is the exact model that was tested.
#
#   scripts/verify-apk-model.sh android/app/build/outputs/apk/debug/app-debug.apk
#
# 1. Finds every model file in the APK.
# 2. Compares it byte for byte with the copy in the source assets.
# 3. Runs sherpa-onnx on the copies taken out of the APK and checks the text.
set -euo pipefail

APK="${1:?usage: verify-apk-model.sh path/to/app.apk}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
MODEL="sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"
WORK="$(mktemp -d)"
echo "APK: $APK ($(stat -c%s "$APK") bytes)"
echo "Work dir: $WORK"

unzip -o -q "$APK" 'assets/models/*' -d "$WORK"
ls -l "$WORK/assets/models" "$WORK/assets/models/$MODEL"

echo
echo "== Byte comparison with the source assets =="
for file in "$MODEL/encoder.int8.onnx" "$MODEL/decoder.int8.onnx" "$MODEL/joiner.int8.onnx" \
            "$MODEL/tokens.txt" "silero_vad.onnx"; do
  src="$HERE/android/app/src/main/assets/models/$file"
  got="$WORK/assets/models/$file"
  if [ ! -s "$got" ]; then
    echo "MISSING in APK: $file"
    exit 1
  fi
  a="$(sha256sum "$src" | cut -d' ' -f1)"
  b="$(sha256sum "$got" | cut -d' ' -f1)"
  if [ "$a" != "$b" ]; then
    echo "DIFFERENT: $file"
    exit 1
  fi
  echo "same: $file ($a)"
done

echo
echo "== Transcription with the copy from inside the APK =="
if [ ! -x /tmp/asrvenv/bin/python ]; then
  python3 -m venv /tmp/asrvenv
  /tmp/asrvenv/bin/pip install -q --upgrade pip
  /tmp/asrvenv/bin/pip install -q sherpa-onnx soundfile numpy
fi
[ -s /tmp/en.wav ] || curl -sSL -o /tmp/en.wav \
  "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/en.wav"
[ -s /tmp/noisy-speech.wav ] || curl -sSL -o /tmp/noisy-speech.wav \
  "https://docs.ai-coustics.com/assets/audio/noisy-speech.wav"

ABC="$WORK/assets/models" /tmp/asrvenv/bin/python - <<'PY'
import os
import re
import sherpa_onnx
import soundfile as sf

d = os.path.join(os.environ["ABC"], "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8")
rec = sherpa_onnx.OfflineRecognizer.from_transducer(
    encoder=f"{d}/encoder.int8.onnx",
    decoder=f"{d}/decoder.int8.onnx",
    joiner=f"{d}/joiner.int8.onnx",
    tokens=f"{d}/tokens.txt",
    model_type="nemo_transducer",
    num_threads=2,
)

CASES = [
    ("/tmp/en.wav", "Ask not what your country can do for you, ask what you can do for your country."),
    ("/tmp/noisy-speech.wav", "Concord returned to its place amidst the tents."),
]

def norm(text):
    return re.sub(r"[^a-z0-9 ]", "", text.lower()).split()

failed = 0
for path, expected in CASES:
    audio, sr = sf.read(path, dtype="float32", always_2d=True)
    s = rec.create_stream()
    s.accept_waveform(sr, audio[:, 0])
    rec.decode_stream(s)
    got = s.result.text.strip()
    ok = norm(got) == norm(expected)
    print(f"{path}: {got}")
    print("  PASS" if ok else "  FAIL")
    failed += 0 if ok else 1

print("ALL-PASS" if failed == 0 else f"FAILED-{failed}")
raise SystemExit(1 if failed else 0)
PY

rm -rf "$WORK"
echo "APK model check passed."
