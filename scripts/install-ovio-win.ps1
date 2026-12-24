# Ovio Full Installer for Windows (x64)
# Installs Ovio v1.5.1 + pre-downloads all speech, translation & AI Notes models
# so the app is 100% ready to use on first launch.
#
# Usage (PowerShell):
#   irm https://raw.githubusercontent.com/pulakit001/ovio/main/scripts/install-ovio-win.ps1 | iex
# Optional large AI Notes model (Qwen 3 14B, ~9 GB):
#   $env:OVIO_LLM="qwen3-14b"; irm https://raw.githubusercontent.com/pulakit001/ovio/main/scripts/install-ovio-win.ps1 | iex

$ErrorActionPreference = "Stop"

$Version = if ($env:OVIO_VERSION) { $env:OVIO_VERSION } else { "1.5.1" }
$LlmChoice = if ($env:OVIO_LLM) { $env:OVIO_LLM } else { "qwen3-8b" }

$AppData = Join-Path $env:APPDATA "ovio"
$ModelsDir = Join-Path $AppData "models"
$LlmDir = Join-Path $AppData "local-llm-models"
New-Item -ItemType Directory -Force -Path $ModelsDir, $LlmDir | Out-Null

Write-Host "=== Ovio v$Version Full Setup (Windows x64) ===" -ForegroundColor Cyan

# 0. Python 3.12 (the local transcription engine runs inside a Python env)
function Find-OvioPython {
  $checks = @(
    @("py", @("-3.12")),
    @("py", @("-3.13")),
    @((Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"), @()),
    @((Join-Path $env:LOCALAPPDATA "Programs\Python\Python313\python.exe"), @())
  )
  foreach ($check in $checks) {
    $bin = $check[0]
    $pre = @($check[1])
    try {
      $ver = & $bin @($pre + @("-c", "import sys; print('%d.%d' % sys.version_info[:2])")) 2>$null
      if ("$ver".Trim() -match '^3\.1[23]$') { return $true }
    } catch {}
  }
  return $false
}
if (-not (Find-OvioPython)) {
  Write-Host "[0/5] Installing Python 3.12..."
  $PyInstaller = Join-Path $env:TEMP "python-3.12.10-amd64.exe"
  Invoke-WebRequest -Uri "https://www.python.org/ftp/python/3.12.10/python-3.12.10-amd64.exe" -OutFile $PyInstaller -UseBasicParsing
  Start-Process -FilePath $PyInstaller -ArgumentList "/quiet","InstallAllUsers=0","PrependPath=1","Include_test=0","Shortcuts=0" -Wait
} else {
  Write-Host "[0/5] Python 3.12 already present - skipping."
}

# 1. Download & launch Ovio-Setup.exe
$Installer = Join-Path $env:TEMP "Ovio-Setup-$Version.exe"
$ReleaseUrl = "https://github.com/pulakit001/ovio/releases/download/v$Version/Ovio-Setup.exe"
Write-Host "[1/5] Downloading Ovio-Setup.exe..."
Invoke-WebRequest -Uri $ReleaseUrl -OutFile $Installer -UseBasicParsing
Write-Host "[1/5] Installing Ovio..."
Start-Process -FilePath $Installer -ArgumentList "/S" -Wait

function Download-HfRepo {
  param(
    [string]$Repo,
    [string]$Dest,
    [string[]]$Include
  )
  New-Item -ItemType Directory -Force -Path $Dest | Out-Null
  $Marker = Join-Path $Dest ".ovio-download-complete"
  if (Test-Path $Marker) {
    Write-Host "    Already complete: $Dest"
    return
  }
  foreach ($Rel in $Include) {
    $Out = Join-Path $Dest $Rel
    if ((Test-Path $Out) -and ((Get-Item $Out).Length -gt 0)) { continue }
    $Url = "https://huggingface.co/$Repo/resolve/main/$Rel"
    Write-Host "    -> $Rel"
    Invoke-WebRequest -Uri $Url -OutFile $Out -UseBasicParsing
  }
  New-Item -ItemType File -Force -Path $Marker | Out-Null
}

# 2. Parakeet-TDT v3 (~2.3 GB)
$ParakeetPath = Join-Path $ModelsDir "parakeet-tdt-0.6b-v3.nemo"
if (-not (Test-Path $ParakeetPath)) {
  Write-Host "[2/5] Downloading Parakeet-TDT v3 (~2.3 GB)..."
  Invoke-WebRequest -Uri "https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3/resolve/main/parakeet-tdt-0.6b-v3.nemo" -OutFile $ParakeetPath -UseBasicParsing
} else {
  Write-Host "[2/5] Parakeet-TDT v3 already present - skipping."
}

# 3. Qwen3-ASR 0.6B HF (~1.6 GB)
Write-Host "[3/5] Checking Qwen3-ASR 0.6B..."
Download-HfRepo -Repo "Qwen/Qwen3-ASR-0.6B-hf" -Dest (Join-Path $ModelsDir "qwen3-asr-0.6b-hf") -Include @(
  "config.json", "generation_config.json", "model.safetensors",
  "processor_config.json", "chat_template.jinja", "tokenizer.json", "tokenizer_config.json"
)

# 4. NLLB-200 Hindi <-> English (~625 MB)
Write-Host "[4/5] Checking NLLB-200 Hindi <-> English translator..."
Download-HfRepo -Repo "JustFrederik/nllb-200-distilled-600M-ct2-int8" -Dest (Join-Path $ModelsDir "nllb-200-distilled-600M-ct2-int8") -Include @(
  "config.json", "model.bin", "sentencepiece.bpe.model", "shared_vocabulary.txt",
  "special_tokens_map.json", "tokenizer.json", "tokenizer_config.json"
)

# 5. Local AI Notes LLM
switch ($LlmChoice) {
  "qwen2.5-3b" {
    $LlmUrl = "https://huggingface.co/bartowski/Qwen2.5-3B-Instruct-GGUF/resolve/main/Qwen2.5-3B-Instruct-Q4_K_M.gguf"
    $LlmFile = "hf_bartowski_Qwen2.5-3B-Instruct.Q4_K_M.gguf"
  }
  "qwen3-14b" {
    $LlmUrl = "https://huggingface.co/bartowski/Qwen_Qwen3-14B-GGUF/resolve/main/Qwen_Qwen3-14B-Q4_K_M.gguf"
    $LlmFile = "hf_bartowski_Qwen_Qwen3-14B.Q4_K_M.gguf"
  }
  default {
    $LlmChoice = "qwen3-8b"
    $LlmUrl = "https://huggingface.co/bartowski/Qwen_Qwen3-8B-GGUF/resolve/main/Qwen_Qwen3-8B-Q4_K_M.gguf"
    $LlmFile = "hf_bartowski_Qwen_Qwen3-8B.Q4_K_M.gguf"
  }
}

$LlmPath = Join-Path $LlmDir $LlmFile
if (-not (Test-Path $LlmPath)) {
  Write-Host "[5/5] Downloading AI Notes model ($LlmChoice)..."
  Invoke-WebRequest -Uri $LlmUrl -OutFile $LlmPath -UseBasicParsing
} else {
  Write-Host "[5/5] AI Notes model ($LlmChoice) already present - skipping."
}
@{ path = $LlmPath } | ConvertTo-Json -Compress | Set-Content -Path (Join-Path $LlmDir "$LlmChoice.json") -Encoding UTF8

$SettingsFile = Join-Path $AppData "ovio-settings.json"
if (-not (Test-Path $SettingsFile)) {
  @{ aiProvider = "localOnly"; localLlmModel = $LlmChoice; localSttModel = "qwen3" } | ConvertTo-Json -Compress | Set-Content -Path $SettingsFile -Encoding UTF8
}

Write-Host ""
Write-Host "All done! Ovio v$Version and all models are installed and ready." -ForegroundColor Green
