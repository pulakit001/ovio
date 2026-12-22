#!/usr/bin/env bash
# Ovio Full Installer for macOS (Apple Silicon & Intel)
# Installs Ovio v1.5.0 + pre-downloads all speech, translation & AI Notes models
# so the app is 100% ready to use on first launch.
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/pulakit001/ovio/main/scripts/install-ovio-mac.sh | bash
# Optional large AI Notes model (Qwen 3 14B, ~9 GB):
#   OVIO_LLM=qwen3-14b curl -fsSL https://raw.githubusercontent.com/pulakit001/ovio/main/scripts/install-ovio-mac.sh | bash

set -euo pipefail

VERSION="${OVIO_VERSION:-1.5.0}"
ARCH="$(uname -m)"
if [ "$ARCH" = "arm64" ]; then
  DMG_NAME="Ovio-mac-arm64.dmg"
  IS_ARM=1
else
  DMG_NAME="Ovio-mac-x64.dmg"
  IS_ARM=0
fi

APP_SUPPORT="$HOME/Library/Application Support/ovio"
MODELS_DIR="$APP_SUPPORT/models"
LLM_DIR="$APP_SUPPORT/local-llm-models"
LLM_CHOICE="${OVIO_LLM:-qwen3-8b}"

mkdir -p "$MODELS_DIR" "$LLM_DIR"

echo "=== Ovio v${VERSION} Full Setup (macOS ${ARCH}) ==="

# 1. Install Ovio.app if not already present (or if upgrading)
if command -v brew >/dev/null 2>&1; then
  echo "[1/5] Installing Ovio via Homebrew cask..."
  brew install --cask pulakit001/ovio/ovio || brew upgrade --cask pulakit001/ovio/ovio || true
else
  echo "[1/5] Downloading ${DMG_NAME}..."
  TMP_DMG="$(mktemp -t ovio).dmg"
  curl -fL "https://github.com/pulakit001/ovio/releases/download/v${VERSION}/${DMG_NAME}" -o "$TMP_DMG"
  MNT="$(mktemp -d -t oviomnt)"
  hdiutil attach "$TMP_DMG" -nobrowse -quiet -mountpoint "$MNT"
  rm -rf "/Applications/Ovio.app"
  ditto "$MNT/Ovio.app" "/Applications/Ovio.app"
  hdiutil detach "$MNT" -quiet
  rm -rf "$TMP_DMG" "$MNT"
fi

xattr -dr com.apple.quarantine "/Applications/Ovio.app" 2>/dev/null || true

# 2. Download Parakeet-TDT v3 STT (~2.3 GB)
PARAKEET_FILE="$MODELS_DIR/parakeet-tdt-0.6b-v3.nemo"
if [ -f "/Applications/Ovio.app/Contents/Resources/models/parakeet-tdt-0.6b-v3.nemo" ] || [ -s "$PARAKEET_FILE" ]; then
  echo "[2/5] Parakeet-TDT v3 already present — skipping."
else
  echo "[2/5] Downloading Parakeet-TDT v3 (~2.3 GB)..."
  curl -fL -C - "https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3/resolve/main/parakeet-tdt-0.6b-v3.nemo" -o "$PARAKEET_FILE"
fi

# 3. Download Qwen3-ASR 0.6B (MLX 8-bit on Apple Silicon, HF on Intel)
download_hf_repo() {
  local repo="$1"
  local dest="$2"
  local include_csv="${3:-}"
  mkdir -p "$dest"
  if [ -f "$dest/.ovio-download-complete" ]; then
    echo "    Already complete: $dest"
    return 0
  fi
  python3 - "$repo" "$dest" "$include_csv" <<'PY'
import json, os, sys, urllib.request

repo, dest, include_csv = sys.argv[1], sys.argv[2], sys.argv[3]
wanted = {x.strip() for x in include_csv.split(",") if x.strip()}
meta_url = f"https://huggingface.co/api/models/{repo}"
with urllib.request.urlopen(meta_url, timeout=60) as resp:
    meta = json.loads(resp.read().decode("utf-8"))

files = [s["rfilename"] for s in meta.get("siblings", [])]
if wanted:
    files = [f for f in files if f in wanted]

for rel in files:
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
if [ "$IS_ARM" = "1" ]; then
  if [ -d "/Applications/Ovio.app/Contents/Resources/models/qwen3-asr-0.6b" ]; then
    echo "    Bundled inside Ovio.app — skipping."
  else
    download_hf_repo "moona3k/mlx-qwen3-asr-0.6b-8bit" "$MODELS_DIR/qwen3-asr-0.6b"
  fi
else
  download_hf_repo "Qwen/Qwen3-ASR-0.6B-hf" "$MODELS_DIR/qwen3-asr-0.6b-hf" \
    "config.json,generation_config.json,model.safetensors,processor_config.json,chat_template.jinja,tokenizer.json,tokenizer_config.json"
fi

# 4. Download NLLB-200 Hindi <-> English offline translator (~625 MB)
echo "[4/5] Checking NLLB-200 Hindi <-> English translator..."
if [ -d "/Applications/Ovio.app/Contents/Resources/models/nllb-200-distilled-600M-ct2-int8" ]; then
  echo "    Bundled inside Ovio.app — skipping."
else
  download_hf_repo "JustFrederik/nllb-200-distilled-600M-ct2-int8" "$MODELS_DIR/nllb-200-distilled-600M-ct2-int8" \
    "config.json,model.bin,sentencepiece.bpe.model,shared_vocabulary.txt,special_tokens_map.json,tokenizer.json,tokenizer_config.json"
fi

# 5. Download Local AI Notes LLM (default: Qwen 3 8B ~5.0 GB)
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
if [ -s "$LLM_PATH" ]; then
  echo "[5/5] AI Notes model ($LLM_CHOICE) already downloaded — skipping."
else
  echo "[5/5] Downloading AI Notes model ($LLM_CHOICE)..."
  curl -fL -C - "$LLM_URL" -o "$LLM_PATH"
fi
printf '{"path":"%s"}\n' "$LLM_PATH" > "$LLM_DIR/${LLM_CHOICE}.json"

# Point default settings at the newly installed model if not already configured
SETTINGS_FILE="$APP_SUPPORT/ovio-settings.json"
if [ ! -f "$SETTINGS_FILE" ]; then
  printf '{"aiProvider":"localOnly","localLlmModel":"%s","localSttModel":"qwen3"}\n' "$LLM_CHOICE" > "$SETTINGS_FILE"
fi

echo ""
echo "All done! Ovio v${VERSION} and all models are installed and ready."
open -a "/Applications/Ovio.app" || true
