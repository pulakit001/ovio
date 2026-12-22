#!/usr/bin/env bash
# Ovio Full Installer for Linux (x86_64)
# Installs Ovio v1.5.0 AppImage + pre-downloads all speech, translation & AI Notes models.
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/pulakit001/ovio/main/scripts/install-ovio-linux.sh | bash

set -euo pipefail

VERSION="${OVIO_VERSION:-1.5.0}"
LLM_CHOICE="${OVIO_LLM:-qwen3-8b}"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/ovio"
MODELS_DIR="$CONFIG_DIR/models"
LLM_DIR="$CONFIG_DIR/local-llm-models"
APP_DIR="$HOME/.local/bin"
APPIMAGE_PATH="$APP_DIR/Ovio.AppImage"

mkdir -p "$MODELS_DIR" "$LLM_DIR" "$APP_DIR"

echo "=== Ovio v${VERSION} Full Setup (Linux x86_64) ==="
echo "[1/5] Downloading Ovio-x86_64.AppImage..."
curl -fL "https://github.com/pulakit001/ovio/releases/download/v${VERSION}/Ovio-x86_64.AppImage" -o "$APPIMAGE_PATH"
chmod +x "$APPIMAGE_PATH"

PARAKEET_FILE="$MODELS_DIR/parakeet-tdt-0.6b-v3.nemo"
if [ ! -s "$PARAKEET_FILE" ]; then
  echo "[2/5] Downloading Parakeet-TDT v3 (~2.3 GB)..."
  curl -fL -C - "https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3/resolve/main/parakeet-tdt-0.6b-v3.nemo" -o "$PARAKEET_FILE"
fi

download_hf_repo() {
  local repo="$1" dest="$2" include_csv="$3"
  mkdir -p "$dest"
  [ -f "$dest/.ovio-download-complete" ] && { echo "    Already complete: $dest"; return 0; }
  python3 - "$repo" "$dest" "$include_csv" <<'PY'
import os, sys, urllib.request
repo, dest, include_csv = sys.argv[1], sys.argv[2], sys.argv[3]
for rel in [x.strip() for x in include_csv.split(",") if x.strip()]:
    out = os.path.join(dest, rel)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    if os.path.exists(out) and os.path.getsize(out) > 0:
        continue
    url = f"https://huggingface.co/{repo}/resolve/main/{rel}"
    print(f"    -> {rel}")
    with urllib.request.urlopen(url, timeout=180) as r, open(out, "wb") as f:
        while True:
            chunk = r.read(1024 * 1024)
            if not chunk:
                break
            f.write(chunk)
open(os.path.join(dest, ".ovio-download-complete"), "w").close()
PY
}

echo "[3/5] Checking Qwen3-ASR 0.6B..."
download_hf_repo "Qwen/Qwen3-ASR-0.6B-hf" "$MODELS_DIR/qwen3-asr-0.6b-hf" \
  "config.json,generation_config.json,model.safetensors,processor_config.json,chat_template.jinja,tokenizer.json,tokenizer_config.json"

echo "[4/5] Checking NLLB-200 Hindi <-> English translator..."
download_hf_repo "JustFrederik/nllb-200-distilled-600M-ct2-int8" "$MODELS_DIR/nllb-200-distilled-600M-ct2-int8" \
  "config.json,model.bin,sentencepiece.bpe.model,shared_vocabulary.txt,special_tokens_map.json,tokenizer.json,tokenizer_config.json"

case "$LLM_CHOICE" in
  qwen2.5-3b)
    LLM_URL="https://huggingface.co/bartowski/Qwen2.5-3B-Instruct-GGUF/resolve/main/Qwen2.5-3B-Instruct-Q4_K_M.gguf"
    LLM_FILE="hf_bartowski_Qwen2.5-3B-Instruct.Q4_K_M.gguf"
    ;;
  qwen3-14b)
    LLM_URL="https://huggingface.co/bartowski/Qwen_Qwen3-14B-GGUF/resolve/main/Qwen_Qwen3-14B-Q4_K_M.gguf"
    LLM_FILE="hf_bartowski_Qwen_Qwen3-14B.Q4_K_M.gguf"
    ;;
  *)
    LLM_CHOICE="qwen3-8b"
    LLM_URL="https://huggingface.co/bartowski/Qwen_Qwen3-8B-GGUF/resolve/main/Qwen_Qwen3-8B-Q4_K_M.gguf"
    LLM_FILE="hf_bartowski_Qwen_Qwen3-8B.Q4_K_M.gguf"
    ;;
esac

LLM_PATH="$LLM_DIR/$LLM_FILE"
if [ ! -s "$LLM_PATH" ]; then
  echo "[5/5] Downloading AI Notes model ($LLM_CHOICE)..."
  curl -fL -C - "$LLM_URL" -o "$LLM_PATH"
fi
printf '{"path":"%s"}\n' "$LLM_PATH" > "$LLM_DIR/${LLM_CHOICE}.json"

SETTINGS_FILE="$CONFIG_DIR/ovio-settings.json"
if [ ! -f "$SETTINGS_FILE" ]; then
  printf '{"aiProvider":"localOnly","localLlmModel":"%s","localSttModel":"qwen3"}\n' "$LLM_CHOICE" > "$SETTINGS_FILE"
fi

echo ""
echo "All done! Launch with: $APPIMAGE_PATH"
