#!/bin/bash
# Proves the exact Parakeet model the app uses really transcribes speech.
# Runs on a Linux x86_64 machine with Python 3 (no GPU, no phone needed).
set -euo pipefail
cd /tmp

MODEL_DIR=/tmp/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8

python3 -m venv /tmp/asrvenv
/tmp/asrvenv/bin/pip install -q --upgrade pip
/tmp/asrvenv/bin/pip install -q sherpa-onnx soundfile numpy

if [ ! -d "$MODEL_DIR" ]; then
  curl -sSL -o /tmp/parakeet.tar.bz2 \
    "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8.tar.bz2"
  tar xjf /tmp/parakeet.tar.bz2 -C /tmp
fi
ls -l "$MODEL_DIR"/*.onnx

# Sample 1: clean, documented reference text.
[ -s /tmp/en.wav ] || curl -sSL -o /tmp/en.wav \
  "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/en.wav"

# Sample 2: 16 kHz mono speech with background noise.
[ -s /tmp/noisy-speech.wav ] || curl -sSL -o /tmp/noisy-speech.wav \
  "https://docs.ai-coustics.com/assets/audio/noisy-speech.wav"

cat > /tmp/transcribe.py <<'PY'
import re
import sherpa_onnx
import soundfile as sf

d = "/tmp/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"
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
    print(f"{path} (sr={sr}, dur={len(audio)/sr:.2f}s)")
    print(f"  got     : {got}")
    print(f"  expected: {expected}")
    print(f"  result  : {'PASS' if ok else 'FAIL'}")
    if not ok:
        failed += 1

print("ALL-PASS" if failed == 0 else f"FAILED-{failed}")
PY

/tmp/asrvenv/bin/python /tmp/transcribe.py
