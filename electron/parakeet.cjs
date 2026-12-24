// Local STT sidecar manager (NeMo models).
//
// Owns the full lifecycle of the local transcription engine:
//   1. A Python virtualenv with nemo_toolkit[asr] + fastapi + uvicorn
//      ("the engine"), built once on demand under userData/parakeet/venv.
//   2. One model file under userData/models, from the registry below.
//   3. The parakeet_server.py FastAPI/WebSocket sidecar process.
//
// Both checkpoints below are NeMo models served by the SAME Python engine, so
// switching models is a restart of the sidecar, not a new runtime:
//
//   parakeet  Parakeet-TDT 0.6B v3   ~2.5 GB  25 European languages, English best
//   qwen3     Qwen3-ASR 0.6B         ~0.8 GB  Hindi, Hinglish, 30 languages (all OSes)
//   nemotron  Nemotron 3.5 ASR 0.6B  ~2.2 GB  40 locales (parked)
//
// Parakeet runs on NeMo. Qwen3-ASR runs on MLX on Apple Silicon and on
// Hugging Face Transformers (PyTorch: CUDA, MPS or CPU) on Windows, Linux and
// Intel Macs, so the same model works on every operating system.
//
// Offline translation (Hindi <-> English) uses NLLB-200 distilled 600M
// (CTranslate2 int8, CC-BY-NC-4.0) through a separate worker process. It lives
// under userData/models and is downloaded as part of the Hindi pack.
//
// Nemotron is parked for now: it loads slowly and its streaming output was not
// reliable enough to ship. Its registry entry stays so re-enabling it is one
// flag, but it is hidden from the UI and cannot be selected while
// NEMOTRON_ENABLED is false. The downloaded .nemo file is left untouched.
//
// Both detect the spoken language themselves; there is no language flag to set.
//
// The sidecar streams stateful, full-context transcripts over a WebSocket —
// see electron/parakeet_server.py for the protocol.

const { app, net } = require("electron");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const IS_WIN = process.platform === "win32";
const IS_MAC_ARM = process.platform === "darwin" && process.arch === "arm64";

// Official Python installer for Windows, used only when no Python is found.
const PYTHON_WIN_VERSION = "3.12.10";
const PYTHON_WIN_URL = `https://www.python.org/ftp/python/${PYTHON_WIN_VERSION}/python-${PYTHON_WIN_VERSION}-amd64.exe`;

// ---------------------------------------------------------------------------
// Model registry
// ---------------------------------------------------------------------------

// Qwen3-ASR has two runtimes with the same model weights and quality:
//   Apple Silicon: MLX 8-bit build (fast, Metal)
//   Windows / Linux / Intel Mac: Hugging Face Transformers build (CUDA, MPS or CPU)
const QWEN3_DEF = IS_MAC_ARM
  ? {
      id: "qwen3",
      title: "Qwen3-ASR 0.6B",
      kind: "repo",
      engines: ["mlx"],
      repo: "moona3k/mlx-qwen3-asr-0.6b-8bit",
      dir: "qwen3-asr-0.6b",
      sizeLabel: "~0.8 GB",
      languages: 30,
      languageLabel: "30 languages · Hindi, Hinglish, English · works on Mac, Windows and Linux",
    }
  : {
      id: "qwen3",
      title: "Qwen3-ASR 0.6B",
      kind: "repo",
      engines: ["torch"],
      repo: "Qwen/Qwen3-ASR-0.6B-hf",
      dir: "qwen3-asr-0.6b-hf",
      include: [
        "config.json", "generation_config.json", "model.safetensors",
        "processor_config.json", "chat_template.jinja", "tokenizer.json",
        "tokenizer_config.json",
      ],
      sizeLabel: "~1.6 GB",
      languages: 30,
      languageLabel: "30 languages · Hindi, Hinglish, English · works on Mac, Windows and Linux",
    };

const MODELS = {
  parakeet: {
    id: "parakeet",
    title: "Parakeet-TDT v3",
    file: "parakeet-tdt-0.6b-v3.nemo",
    url: "https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3/resolve/main/parakeet-tdt-0.6b-v3.nemo",
    sizeLabel: "~2.5 GB",
    languages: 25,
    languageLabel: "25 European languages",
    kind: "nemo",
    engines: ["nemo"],
  },
  qwen3: QWEN3_DEF,
  nemotron: {
    id: "nemotron",
    title: "Nemotron 3.5 ASR",
    file: "nemotron-3.5-asr-streaming-0.6b.nemo",
    url: "https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b/resolve/main/nemotron-3.5-asr-streaming-0.6b.nemo",
    sizeLabel: "~2.2 GB",
    languages: 40,
    languageLabel: "40 languages, incl. Hindi, Japanese, Korean",
    kind: "nemo",
    engines: ["nemo"],
  },
};

// Offline translation (both directions): NLLB-200 distilled 600M, CTranslate2
// int8. One model handles Hindi -> English and English -> Hindi, and it is far
// more accurate than the old pair of Marian/OPUS-MT models.
const NLLB_MODEL = {
  title: "Hindi to English",
  repo: "JustFrederik/nllb-200-distilled-600M-ct2-int8",
  dir: "nllb-200-distilled-600M-ct2-int8",
  include: [
    "config.json", "model.bin", "sentencepiece.bpe.model", "shared_vocabulary.txt",
    "special_tokens_map.json", "tokenizer.json", "tokenizer_config.json",
  ],
  sizeLabel: "~625 MB",
};
const TRANSLATION_MODELS = {
  "hi-en": { ...NLLB_MODEL, id: "hi-en", title: "Hindi to English" },
  "en-hi": { ...NLLB_MODEL, id: "en-hi", title: "English to Hindi" },
};

const DEFAULT_MODEL = "parakeet";
let activeModelId = DEFAULT_MODEL;

// Which engine families a model needs in the shared Python venv.
function kindsOf(modelId) {
  const def = MODELS[modelId];
  if (!def) return ["nemo"];
  if (def.engines) return def.engines.slice();
  if (def.kind === "repo") return ["torch"];
  return ["nemo"];
}

// Flip to true to bring Nemotron back into Settings and the model picker.
const NEMOTRON_ENABLED = false;

function modelEnabled(id) {
  if (String(id) === "nemotron") return NEMOTRON_ENABLED;
  return true;
}

// Per-family engine version. Each family has its own marker, so adding the
// Qwen runtime never forces an existing Parakeet install to re-download NeMo.
const ENGINE_VERSION = { nemo: 1, mlx: 1, torch: 1, translate: 2 };
const ENGINE_PACKAGES = {
  nemo: ["nemo_toolkit[asr]"],
  mlx: ["mlx-qwen3-asr"],
  // Cross-platform Qwen3-ASR runtime (CUDA, MPS or CPU).
  torch: ["transformers>=5.13.0", "torch"],
  // NLLB translation runs through CTranslate2; tokenizers come from transformers.
  translate: ["ctranslate2>=4.2", "transformers>=4.40", "sentencepiece", "protobuf"],
  shared: ["fastapi", "uvicorn", "websockets", "numpy", "requests"],
};
function packagesFor(kind) {
  return [...(ENGINE_PACKAGES[kind] || []), ...ENGINE_PACKAGES.shared];
}
// NeMo 3.x (the Parakeet runtime) needs Python >= 3.12; torch wheels exist for
// 3.12 and 3.13 on every OS, so those two are the supported versions.
const PYTHON_MIN = [3, 12];
const PYTHON_MAX = [3, 13];

// Dev/test mode: PARAKEET_STUB=1 makes the manager pretend the engine and
// weights are installed and starts the sidecar with a stub transcriber, so the
// whole app flow (status, streaming, partials UI) works without the ~3 GB
// install. See scripts/test-parakeet.mjs.
const STUB_MODE = process.env.PARAKEET_STUB === "1";

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

const engine = {
  state: "missing", // missing | installing | ready | error
  step: null, // python | venv | pip | packages — what the installer is doing now
  error: null,
  log: [],
  inflight: null,
};

// Per-model download state, so switching models never shows the other one's
// progress (or lets two downloads of the same file start twice).
const weightsState = {};
function ws(id) {
  if (!weightsState[id]) {
    weightsState[id] = { downloading: false, progress: 0, received: 0, total: 0, inflight: null };
  }
  return weightsState[id];
}

const server = {
  proc: null,
  port: null,
  device: null,
  modelId: null,
  routeId: null,
  starting: null,
  stopping: false,
  restartAttempts: 0,
  lastRestartAt: 0,
};

let notify = null;
function setNotify(fn) {
  notify = fn;
}
function emit(event) {
  try {
    notify && notify(event, status());
  } catch {}
}

function pushLog(line) {
  engine.log.push(String(line).trimEnd());
  if (engine.log.length > 120) engine.log.splice(0, engine.log.length - 120);
  emit("engine-log");
}

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

function baseDir() {
  return path.join(app.getPath("userData"), "parakeet");
}
function venvDir() {
  return path.join(baseDir(), "venv");
}
function venvPython() {
  return IS_WIN ? path.join(venvDir(), "Scripts", "python.exe") : path.join(venvDir(), "bin", "python");
}
// Always run pip as `python -m pip`. On Windows a running pip.exe cannot
// replace itself during `pip install --upgrade pip` (WinError 5), and that
// single failure made every engine install end in "Engine error".
function venvPipArgs(...args) {
  return ["-m", "pip", ...args];
}
// UTF-8 for every Python child: Windows otherwise prints in cp1252 and log
// lines with model names or symbols crash the pipe reader.
function pythonEnv(extra = {}) {
  return {
    ...process.env,
    PYTHONUTF8: "1",
    PYTHONIOENCODING: "utf-8",
    ...extra,
  };
}
function markerFile() {
  return path.join(venvDir(), ".ovio-engine");
}
function modelsDir() {
  return path.join(app.getPath("userData"), "models");
}
function weightsPath(modelId = activeModelId) {
  const def = MODELS[modelId];
  if (!def) return path.join(modelsDir(), MODELS[DEFAULT_MODEL].file);
  if (def.dir) return path.join(modelsDir(), def.dir);
  return path.join(modelsDir(), def.file);
}
function repoMarker(modelId) {
  return path.join(weightsPath(modelId), ".ovio-download-complete");
}
function translationPath(id) {
  const def = TRANSLATION_MODELS[id];
  return path.join(modelsDir(), def?.dir || `translate-${id}`);
}
function repoDownloaded(dest) {
  return fs.existsSync(path.join(dest, ".ovio-download-complete"));
}

// Packaged builds can ship models inside Contents/Resources/models so the app
// works offline on first launch. User downloads still go to userData/models;
// a bundled model wins when it is complete.
function bundledModelsDir() {
  const override = process.env.OVIO_BUNDLED_MODELS;
  if (override && fs.existsSync(override)) return override;
  if (!app.isPackaged) return null;
  const dir = path.join(process.resourcesPath || "", "models");
  return fs.existsSync(dir) ? dir : null;
}
function dirReady(dir, include) {
  if (!dir) return false;
  if (repoDownloaded(dir)) return true;
  if (!Array.isArray(include) || !include.length) return false;
  return include.every((name) => fs.existsSync(path.join(dir, name)));
}
function bundledWeightsPath(modelId) {
  const root = bundledModelsDir();
  const def = MODELS[modelId];
  if (!root || !def) return null;
  return def.dir ? path.join(root, def.dir) : path.join(root, def.file);
}
function bundledModelReady(modelId) {
  const def = MODELS[modelId];
  const p = bundledWeightsPath(modelId);
  if (!def || !p) return false;
  try {
    if (def.dir) return dirReady(p, def.include);
    return fs.statSync(p).isFile() && fs.statSync(p).size > 100 * 1024 * 1024;
  } catch {
    return false;
  }
}
function resolvedWeightsPath(modelId = activeModelId) {
  return bundledModelReady(modelId) ? bundledWeightsPath(modelId) : weightsPath(modelId);
}
function bundledTranslationPath(id) {
  const root = bundledModelsDir();
  const def = TRANSLATION_MODELS[id];
  if (!root || !def) return null;
  return path.join(root, def.dir || `translate-${id}`);
}
function translationReady(id) {
  const def = TRANSLATION_MODELS[id];
  if (!def) return false;
  return dirReady(bundledTranslationPath(id), def.include) || repoDownloaded(translationPath(id));
}
function resolvedTranslationPath(id) {
  const def = TRANSLATION_MODELS[id];
  const bundled = bundledTranslationPath(id);
  if (def && dirReady(bundled, def.include)) return bundled;
  return translationPath(id);
}
function serverScript() {
  // Packaged builds get the script via extraResources (outside the asar).
  const packaged = path.join(process.resourcesPath || "", "parakeet_server.py");
  if (app.isPackaged && fs.existsSync(packaged)) return packaged;
  return path.join(__dirname, "parakeet_server.py");
}

// The marker file was a plain integer before the MLX engine existed, so both
// shapes are read and a legacy "1" counts as a working NeMo install.
function engineMarkers() {
  const empty = { nemo: 0, mlx: 0, torch: 0, translate: 0 };
  try {
    const raw = fs.readFileSync(markerFile(), "utf8").trim();
    if (raw.startsWith("{")) return { ...empty, ...JSON.parse(raw) };
    return { ...empty, nemo: parseInt(raw, 10) || 0 };
  } catch {
    return empty;
  }
}
function engineKindsInstalled(kinds) {
  if (STUB_MODE) return true;
  if (!fs.existsSync(venvPython())) return false;
  const have = engineMarkers();
  return kinds.every((kind) => (have[kind] || 0) >= ENGINE_VERSION[kind]);
}
function engineInstalled(modelId = activeModelId) {
  if (STUB_MODE) return true;
  return engineKindsInstalled(kindsOf(modelId));
}
function weightsDownloaded(modelId = activeModelId) {
  if (STUB_MODE) return true;
  const def = MODELS[modelId];
  if (!def) return false;
  try {
    if (bundledModelReady(modelId)) return true;
    if (def.dir) return repoDownloaded(weightsPath(modelId));
    return fs.existsSync(weightsPath(modelId)) && fs.statSync(weightsPath(modelId)).size > 100 * 1024 * 1024;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Model selection
// ---------------------------------------------------------------------------

function isLocalModel(id) {
  return (
    Object.prototype.hasOwnProperty.call(MODELS, String(id)) &&
    modelEnabled(id)
  );
}

// Switch the model the sidecar serves. A running sidecar is stopped: the two
// checkpoints cannot share one process, and recording right after a switch
// must load the new one rather than keep transcribing with the old.
function setActiveModel(id) {
  if (!isLocalModel(id)) return { ok: false, error: `unknown local model: ${id}` };
  if (id === activeModelId) return { ok: true, active: activeModelId, restarted: false };
  activeModelId = id;
  const wasRunning = !!(server.proc && server.port);
  if (wasRunning) {
    pushLog(`switching model to ${MODELS[id].title} — restarting sidecar`);
    stopServer();
  }
  emit("model-changed");
  return { ok: true, active: activeModelId, restarted: wasRunning };
}

// ---------------------------------------------------------------------------
// Engine install (venv + pip)
// ---------------------------------------------------------------------------

function execFile(bin, args, opts = {}) {
  const { onOut, onErr, ...spawnOpts } = opts;
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      env: pythonEnv(),
      windowsHide: true,
      ...spawnOpts,
    });
    const handleOut = onOut;
    const handleErr = onErr;
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => {
      out += d;
      if (handleOut) handleOut(d);
    });
    child.stderr.on("data", (d) => {
      err += d;
      if (handleErr) handleErr(d);
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve({ out, err });
      else reject(new Error(`${path.basename(bin)} ${args[0]} exited with code ${code}\n${(err || out).slice(-800)}`));
    });
  });
}

async function findPython() {
  const home = process.env.HOME || process.env.USERPROFILE || "";
  const list = [];
  const add = (bin, pre = []) => { if (bin) list.push({ bin, pre }); };
  add(process.env.PARAKEET_PYTHON);
  if (IS_WIN) {
    const local = process.env.LOCALAPPDATA || "";
    const pf = process.env.ProgramFiles || "C:\\Program Files";
    for (const v of ["3.12", "3.13"]) {
      const n = v.replace(".", "");
      // `py` is the launcher installed by python.org builds. It finds Python
      // even when PATH was not updated, which is the normal Windows case.
      add("py", [`-${v}`]);
      if (local) add(path.join(local, "Programs", "Python", `Python${n}`, "python.exe"));
      add(path.join(pf, `Python${n}`, "python.exe"));
      add(`C:\\Python${n}\\python.exe`);
    }
    add("py", ["-3"]);
    add("python");
    add("python3");
  } else {
    add(path.join(home, ".local/bin/python3.12"));
    add(path.join(home, ".local/bin/python3.13"));
    add("/opt/homebrew/bin/python3.12");
    add("/opt/homebrew/bin/python3.13");
    add("/usr/local/bin/python3.12");
    add("/usr/local/bin/python3.13");
    add("/usr/bin/python3");
    add("python3.12");
    add("python3.13");
    add("python3");
    add("python");
  }
  for (const { bin, pre } of list) {
    try {
      const { out } = await execFile(bin, [
        ...pre, "-c",
        "import sys; print('%d.%d' % sys.version_info[:2]); print(sys.executable)",
      ], { timeout: 15000 });
      const [ver, exe] = out.trim().split(/\r?\n/);
      // The Microsoft Store stub sits in Microsoft\WindowsApps and does
      // nothing when called from a script. Skip it and look further.
      if (IS_WIN && exe && /\\Microsoft\\WindowsApps\\python/i.test(exe)) {
        pushLog(`skipping ${bin}: Microsoft Store placeholder, not a real Python`);
        continue;
      }
      const [maj, min] = String(ver || "").trim().split(".").map((n) => parseInt(n, 10));
      if (maj > PYTHON_MIN[0] || (maj === PYTHON_MIN[0] && min >= PYTHON_MIN[1])) {
        if (maj < PYTHON_MAX[0] || (maj === PYTHON_MAX[0] && min <= PYTHON_MAX[1])) {
          return { bin, pre, version: `${maj}.${min}` };
        }
      }
      pushLog(`skipping ${bin}: Python ${maj}.${min} (need ${PYTHON_MIN.join(".")} to ${PYTHON_MAX.join(".")} for NeMo)`);
    } catch {}
  }
  return null;
}

// One-press setup on a fresh Windows PC: fetch the official Python 3.12
// installer and install it for the current user (no admin prompt, no PATH
// edit needed because findPython checks the per-user install folder).
async function installPythonForWindows() {
  pushLog(`Python 3.12 not found - downloading Python ${PYTHON_WIN_VERSION} from python.org...`);
  const res = await net.fetch(PYTHON_WIN_URL);
  if (!res.ok) throw new Error(`could not download Python (HTTP ${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  const setup = path.join(app.getPath("temp"), `ovio-python-${PYTHON_WIN_VERSION}-amd64.exe`);
  fs.writeFileSync(setup, buf);
  try {
    pushLog("installing Python 3.12 for this user...");
    try {
      await execFile(setup, [
        "/quiet", "InstallAllUsers=0", "PrependPath=1", "Include_test=0", "Shortcuts=0",
      ], { timeout: 900000 });
    } catch (err) {
      // 3010 means "installed, reboot recommended" - the install worked.
      if (!/code 3010/.test(err.message)) throw err;
    }
  } finally {
    try { fs.unlinkSync(setup); } catch {}
  }
}

// Install the Python packages for one or more engine families. Each family
// has its own marker so adding ONNX for Hindi never re-downloads NeMo.
async function installKinds(kinds) {
  if (STUB_MODE) {
    engine.state = "ready";
    pushLog("stub mode: skipping engine install (PARAKEET_STUB=1)");
    emit("engine-ready");
    return { ok: true, stub: true };
  }
  if (engineKindsInstalled(kinds)) {
    engine.state = "ready";
    emit("engine-ready");
    return { ok: true, already: true };
  }
  if (engine.inflight) {
    const previous = await engine.inflight.catch(() => null);
    if (engineKindsInstalled(kinds)) return { ok: true, already: true };
    if (previous === null) throw new Error(engine.error || "Engine install failed");
  }

  engine.inflight = (async () => {
    engine.state = "installing";
    engine.step = "python";
    engine.error = null;
    pushLog("— local STT engine install started —");
    emit("engine-installing");
    try {
      let py = await findPython();
      if (!py && IS_WIN) {
        try {
          await installPythonForWindows();
          py = await findPython();
        } catch (err) {
          pushLog(`automatic Python install failed: ${err.message}`);
        }
      }
      if (!py) {
        throw new Error(
          IS_WIN
            ? 'No suitable Python found. Ovio needs 64-bit Python 3.12. Install it from python.org (tick "Add python.exe to PATH"), then press Try again.'
            : "No suitable Python found. Ovio needs Python 3.12 or 3.13. Install it from python.org (or 'brew install python@3.12' on macOS), then retry."
        );
      }
      pushLog(`using Python ${py.version} at ${py.bin}${py.pre && py.pre.length ? " " + py.pre.join(" ") : ""}`);

      fs.mkdirSync(baseDir(), { recursive: true });
      if (!fs.existsSync(venvPython())) {
        engine.step = "venv";
        emit("engine-step");
        pushLog("creating virtualenv…");
        await execFile(py.bin, [...(py.pre || []), "-m", "venv", venvDir()], { onOut: pushLog, onErr: pushLog });
      }

      engine.step = "pip";
      emit("engine-step");
      pushLog("upgrading pip…");
      await execFile(venvPython(), venvPipArgs("install", "--upgrade", "pip", "wheel", "setuptools"), {
        onOut: pushLog,
        onErr: pushLog,
      });

      // Only the families this model needs. Installing Qwen3-ASR therefore
      // never re-downloads the NeMo stack, and the other way round.
      const have = engineMarkers();
      engine.step = "packages";
      emit("engine-step");
      for (const kind of kinds) {
        if ((have[kind] || 0) >= ENGINE_VERSION[kind]) continue;
        const packages = packagesFor(kind);
        pushLog(`installing ${packages.join(" ")}${kind === "nemo" ? " — this can take 5–15 minutes" : " — this can take a minute"}…`);
        await execFile(venvPython(), venvPipArgs("install", "-U", ...packages), {
          onOut: pushLog,
          onErr: pushLog,
        });
        have[kind] = ENGINE_VERSION[kind];
        fs.writeFileSync(markerFile(), JSON.stringify(have));
      }
      engine.state = "ready";
      engine.step = null;
      pushLog("— engine installed —");
      emit("engine-ready");
      return { ok: true };
    } catch (err) {
      engine.state = "error";
      engine.step = null;
      engine.error = err.message;
      pushLog(`— engine install failed: ${err.message} —`);
      emit("engine-error");
      throw err;
    } finally {
      engine.inflight = null;
    }
  })();

  return engine.inflight;
}

async function installEngine(modelId = activeModelId) {
  return installKinds(kindsOf(modelId));
}

// ---------------------------------------------------------------------------
// Model weights download (one .nemo per model, from HuggingFace)
// ---------------------------------------------------------------------------

// Hugging Face repos (Qwen3-ASR) are many files, not one .nemo. The sidecar's
// own downloader fetches them and reports real byte progress, so this only has
// to start the Python process and translate its JSON lines into app events.
function downloadRepoTo(key, def, dest) {
  const w = ws(key);
  if (STUB_MODE) {
    w.downloading = false;
    w.progress = 1;
    pushLog(`stub mode: skipping ${def.title} repo download (PARAKEET_STUB=1)`);
    emit("weights-downloaded");
    return Promise.resolve(dest);
  }
  if (repoDownloaded(dest)) {
    w.downloading = false;
    w.progress = 1;
    emit("weights-downloaded");
    return Promise.resolve(dest);
  }
  if (w.inflight) return w.inflight;
  if (!fs.existsSync(venvPython())) {
    return Promise.reject(new Error("The local engine is not installed yet — install it first."));
  }

  w.inflight = new Promise((resolve, reject) => {
    fs.mkdirSync(dest, { recursive: true });
    let settled = false;
    const fail = (err) => { if (settled) return; settled = true; w.downloading = false; emit("weights-error"); reject(err); };
    const done = () => { if (settled) return; settled = true; w.downloading = false; w.progress = 1; emit("weights-downloaded"); resolve(dest); };

    w.downloading = true;
    w.progress = 0;
    w.received = 0;
    w.total = 0;
    emit("weights-downloading");

    const args = [serverScript(), "--download-repo", def.repo, "--download-dir", dest];
    if (Array.isArray(def.include) && def.include.length) args.push("--include", def.include.join(","));
    const child = spawn(venvPython(), args, {
      env: pythonEnv({ PYTHONUNBUFFERED: "1" }),
      windowsHide: true,
    });
    let buffer = "";
    let tail = "";
    const handleLine = (line) => {
      let obj;
      try { obj = JSON.parse(line); } catch { tail = `${tail}\n${line}`.slice(-800); return; }
      if (obj.event === "download") {
        w.received = obj.received || 0;
        w.total = obj.total || 0;
        w.progress = obj.progress || 0;
        emit("weights-progress");
      } else if (obj.event === "download-done") {
        done();
      } else if (obj.event === "fatal") {
        fail(new Error(obj.message || `${def.title} download failed`));
      }
    };
    child.stdout.on("data", (d) => {
      buffer += d.toString();
      let idx;
      while ((idx = buffer.indexOf("\n")) >= 0) {
        handleLine(buffer.slice(0, idx).trim());
        buffer = buffer.slice(idx + 1);
      }
    });
    child.stderr.on("data", (d) => { tail = `${tail}\n${d.toString()}`.slice(-800); });
    child.on("error", (err) => fail(err));
    child.on("exit", (code) => {
      if (code === 0 && repoDownloaded(dest)) return done();
      fail(new Error(`${def.title} download failed (exit ${code}): ${tail.trim().split("\n").pop() || "no output"}`));
    });
  }).finally(() => {
    w.inflight = null;
    w.downloading = false;
  });

  return w.inflight;
}

function downloadRepoWeights(modelId) {
  return downloadRepoTo(modelId, MODELS[modelId], weightsPath(modelId));
}

function downloadWeights(modelId = activeModelId) {
  const def = MODELS[modelId];
  if (!def) return Promise.reject(new Error(`unknown local model: ${modelId}`));
  const w = ws(modelId);

  if (def.kind === "repo") {
    if (bundledModelReady(modelId) || repoDownloaded(weightsPath(modelId))) {
      w.downloading = false;
      w.progress = 1;
      emit("weights-downloaded");
      return Promise.resolve(resolvedWeightsPath(modelId));
    }
    return downloadRepoWeights(modelId);
  }

  if (STUB_MODE) {
    w.downloading = false;
    w.progress = 1;
    pushLog(`stub mode: skipping ${def.title} weights download (PARAKEET_STUB=1)`);
    emit("weights-downloaded");
    return Promise.resolve(weightsPath(modelId));
  }
  if (weightsDownloaded(modelId)) {
    w.downloading = false;
    w.progress = 1;
    emit("weights-downloaded");
    return Promise.resolve(resolvedWeightsPath(modelId));
  }
  if (w.inflight) return w.inflight;

  w.inflight = new Promise((resolve, reject) => {
    fs.mkdirSync(modelsDir(), { recursive: true });
    const dest = weightsPath(modelId);
    const tmp = dest + ".part";
    const request = net.request(def.url);
    let received = 0;
    let total = 0;
    let fileStream = null;
    let lastEmit = 0;

    w.downloading = true;
    w.progress = 0;
    w.received = 0;
    w.total = 0;
    emit("weights-downloading");

    request.on("response", (response) => {
      if (response.statusCode >= 400) {
        reject(new Error(`${def.title} download failed (HTTP ${response.statusCode})`));
        request.abort();
        return;
      }
      total = parseInt(response.headers["content-length"], 10) || 0;
      w.total = total;
      fileStream = fs.createWriteStream(tmp);
      response.on("data", (chunk) => {
        received += chunk.length;
        fileStream.write(chunk);
        const progress = total ? received / total : 0;
        w.progress = progress;
        w.received = received;
        const now = Date.now();
        if (now - lastEmit > 250) {
          lastEmit = now;
          emit("weights-progress");
        }
      });
      response.on("end", () => {
        fileStream.end(() => {
          try {
            fs.renameSync(tmp, dest);
            w.downloading = false;
            w.progress = 1;
            w.received = total || received;
            resolve(dest);
            emit("weights-downloaded");
          } catch (err) {
            reject(err);
          }
        });
      });
      response.on("error", reject);
    });
    request.on("error", (err) => {
      try {
        fileStream && fileStream.close();
        fs.existsSync(tmp) && fs.unlinkSync(tmp);
      } catch {}
      w.downloading = false;
      w.received = 0;
      w.total = 0;
      emit("weights-error");
      reject(err);
    });
    request.end();
  }).finally(() => {
    w.inflight = null;
    w.downloading = false;
  });

  return w.inflight;
}

// One-press setup. The engine and the model file are two separate downloads
// and the UI used to reveal them one after the other, so people had to press a
// second button before their model finished installing. They don't depend on
// each other, so start both at once and answer with one result when both finish.
// Qwen3-ASR is the exception: its download runs inside the Python venv, so the
// engine has to exist first.
async function setup(modelId = activeModelId) {
  const def = MODELS[modelId];
  if (!def) throw new Error(`unknown local model: ${modelId}`);
  if (def.kind === "repo") {
    await installEngine(modelId);
    await downloadWeights(modelId);
    return { ok: true };
  }
  const [engineResult, weightsResult] = await Promise.allSettled([
    installEngine(modelId),
    downloadWeights(modelId),
  ]);
  if (engineResult.status === "rejected") throw engineResult.reason;
  if (weightsResult.status === "rejected") throw weightsResult.reason;
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Sidecar server lifecycle
// ---------------------------------------------------------------------------

function ensureServer(modelId = activeModelId) {
  if (!isLocalModel(modelId)) {
    return Promise.reject(new Error(`Unknown local model: ${modelId}`));
  }
  // A sidecar already serving this model can be reused. One serving a
  // DIFFERENT model must be replaced, or the transcript would come from the
  // wrong checkpoint after the user switches.
  if (server.proc && server.port && server.modelId === modelId) {
    return Promise.resolve({ port: server.port, device: server.device, model: server.modelId });
  }
  if (server.starting) {
    return server.starting.then((result) => {
      if (result?.model === modelId) return result;
      return ensureServer(modelId);
    });
  }
  if (server.proc) stopServer();

  if (!engineInstalled(modelId)) {
    return Promise.reject(new Error("The local transcription engine is not installed yet — install it from Settings → Transcription."));
  }
  if (!weightsDownloaded(modelId)) {
    return Promise.reject(new Error(`The ${MODELS[modelId].title} model is not downloaded yet.`));
  }

  const def = MODELS[modelId];
  server.stopping = false;
  server.starting = new Promise((resolve, reject) => {
    // The sidecar hosts both engines; the route tells it which one to load.
    const route = def.kind === "repo" ? "qwen3" : "parakeet";
    const args = [serverScript(), "--port", "0", "--route", route];
    if (STUB_MODE) {
      args.push("--model-path", "stub");
    } else {
      if (def.kind === "nemo") args.push("--model-path", resolvedWeightsPath(modelId));
      if (def.kind === "repo") {
        args.push("--qwen3-path", resolvedWeightsPath(modelId));
        args.push("--qwen3-backend", def.engines && def.engines[0] === "mlx" ? "mlx" : "transformers");
      }
    }
    pushLog(`starting sidecar for ${def.title}: ${path.basename(venvPython())} ${path.basename(serverScript())}${STUB_MODE ? " (stub)" : ""}`);
    const spawnEnv = pythonEnv({ PYTHONUNBUFFERED: "1", OMP_NUM_THREADS: process.env.OMP_NUM_THREADS || "4" });
    if (STUB_MODE) spawnEnv.PARAKEET_STUB = "1";
    const py = STUB_MODE ? (process.env.PARAKEET_PYTHON || "python3") : venvPython();
    let proc;
    try {
      proc = spawn(py, args, {
        stdio: ["ignore", "pipe", "pipe"],
        env: spawnEnv,
        windowsHide: true,
      });
    } catch (err) {
      reject(err);
      return;
    }
    server.proc = proc;
    server.modelId = modelId;
    server.routeId = route;

    const timeout = setTimeout(() => {
      reject(new Error("The local engine took longer than 120s to start (the first model load can be slow — try again)."));
      try { proc.kill(); } catch {}
    }, 120000);

    let buffer = "";
    const handleLine = (line) => {
      let obj;
      try { obj = JSON.parse(line); } catch { return; }
      if (obj.event === "ready") {
        server.port = obj.port;
        server.device = obj.device;
        server.restartAttempts = 0;
        clearTimeout(timeout);
        pushLog(`sidecar ready on port ${obj.port} (${obj.device}${obj.load_seconds ? `, loaded in ${obj.load_seconds}s` : ""})`);
        resolve({ port: obj.port, device: obj.device, model: modelId });
        emit("server-ready");
      } else if (obj.event === "status") {
        pushLog(obj.message);
      } else if (obj.event === "fatal") {
        clearTimeout(timeout);
        reject(new Error(obj.message || "The local engine failed to load the model"));
      }
    };

    proc.stdout.on("data", (d) => {
      buffer += d.toString();
      let idx;
      while ((idx = buffer.indexOf("\n")) >= 0) {
        handleLine(buffer.slice(0, idx).trim());
        buffer = buffer.slice(idx + 1);
      }
    });
    proc.stderr.on("data", (d) => pushLog(d.toString()));
    proc.on("exit", (code) => {
      clearTimeout(timeout);
      server.proc = null;
      server.port = null;
      server.device = null;
      server.modelId = null;
      server.starting = null;
      emit("server-stopped");
      if (!server.stopping && app && weightsDownloaded()) {
        // Crash watchdog — restart with a capped backoff.
        const now = Date.now();
        if (server.restartAttempts < 5 && now - server.lastRestartAt > 30000) {
          server.restartAttempts += 1;
          server.lastRestartAt = now;
          pushLog(`sidecar exited (code ${code}) — restarting (attempt ${server.restartAttempts})`);
          setTimeout(() => {
            if (!server.stopping && !server.proc) ensureServer().catch((e) => pushLog(`restart failed: ${e.message}`));
          }, 3000);
        }
      }
    });
    proc.on("error", (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });

  return server.starting.finally(() => {
    server.starting = null;
  });
}

function stopServer() {
  server.stopping = true;
  if (server.proc) {
    try { server.proc.kill(); } catch {}
    server.proc = null;
    server.port = null;
    server.device = null;
    server.modelId = null;
  }
}

// ---------------------------------------------------------------------------
// Offline translation worker (OPUS-MT Hindi <-> English)
// ---------------------------------------------------------------------------

const translate = { proc: null, pending: new Map(), seq: 0, buffer: "", starting: null };

function translateWorkerScript() {
  const packaged = path.join(process.resourcesPath || "", "translate_worker.py");
  if (app.isPackaged && fs.existsSync(packaged)) return packaged;
  return path.join(__dirname, "translate_worker.py");
}

function stopTranslateWorker() {
  if (translate.proc) {
    try { translate.proc.kill(); } catch {}
  }
  translate.proc = null;
  translate.starting = null;
  for (const waiter of translate.pending.values()) waiter.reject(new Error("Translation worker stopped"));
  translate.pending.clear();
  translate.buffer = "";
}

function ensureTranslateWorker() {
  if (translate.proc) return Promise.resolve(translate.proc);
  if (translate.starting) return translate.starting;
  translate.starting = new Promise((resolve, reject) => {
    let proc;
    try {
      proc = spawn(venvPython(), [
        translateWorkerScript(),
        "--nllb-path", resolvedTranslationPath("hi-en"),
      ], {
        stdio: ["pipe", "pipe", "pipe"],
        env: pythonEnv({ PYTHONUNBUFFERED: "1", TOKENIZERS_PARALLELISM: "false" }),
        windowsHide: true,
      });
    } catch (err) {
      translate.starting = null;
      reject(err);
      return;
    }
    translate.proc = proc;
    translate.buffer = "";
    proc.stdout.on("data", (d) => {
      translate.buffer += d.toString();
      let idx;
      while ((idx = translate.buffer.indexOf("\n")) >= 0) {
        const line = translate.buffer.slice(0, idx).trim();
        translate.buffer = translate.buffer.slice(idx + 1);
        if (!line) continue;
        let obj;
        try { obj = JSON.parse(line); } catch { continue; }
        const waiter = translate.pending.get(obj.id);
        if (!waiter) continue;
        translate.pending.delete(obj.id);
        if (obj.ok) waiter.resolve(String(obj.text || ""));
        else waiter.reject(new Error(obj.error || "Translation failed"));
      }
    });
    proc.stderr.on("data", (d) => pushLog(`[translate] ${String(d).trim()}`));
    proc.on("error", (err) => {
      translate.proc = null;
      translate.starting = null;
      reject(err);
    });
    proc.on("exit", (code) => {
      if (translate.proc === proc) translate.proc = null;
      translate.starting = null;
      for (const waiter of translate.pending.values()) waiter.reject(new Error(`Translation worker exited (${code})`));
      translate.pending.clear();
    });
    translate.starting = null;
    resolve(proc);
  });
  return translate.starting || Promise.resolve(translate.proc);
}

function translationStatus() {
  const models = Object.values(TRANSLATION_MODELS).map((def) => {
    const s = ws(`translate:${def.id}`);
    return {
      ...def,
      downloaded: translationReady(def.id),
      downloading: s.downloading,
      progress: s.progress,
      received: s.received,
      total: s.total,
    };
  });
  const engineReady = engineKindsInstalled(["translate"]);
  return {
    engineReady,
    allDownloaded: models.every((m) => m.downloaded),
    ready: engineReady && models.every((m) => m.downloaded),
    models,
  };
}

function downloadTranslation(id) {
  const def = TRANSLATION_MODELS[id];
  if (!def) return Promise.reject(new Error(`unknown translation model: ${id}`));
  if (!engineKindsInstalled(["translate"])) {
    return Promise.reject(new Error("The translation engine is not installed yet. Download the Hindi pack in Settings."));
  }
  if (translationReady(id)) {
    const s = ws(`translate:${id}`);
    s.downloading = false;
    s.progress = 1;
    emit("weights-downloaded");
    return Promise.resolve(resolvedTranslationPath(id));
  }
  return downloadRepoTo(`translate:${id}`, def, translationPath(id));
}

// One press: Qwen3-ASR engine + translation packages, then the Qwen3-ASR
// model and both translation models. This is the optional Hindi pack.
async function setupHindiPack() {
  await installKinds([...kindsOf("qwen3"), "translate"]);
  const pack = ws("hindi-pack");
  if (pack.inflight) return pack.inflight;
  pack.inflight = (async () => {
    pack.downloading = true;
    pack.progress = 0;
    emit("weights-downloading");
    const steps = [
      ["qwen3", () => downloadWeights("qwen3")],
      ["hi-en", () => downloadTranslation("hi-en")],
      ["en-hi", () => downloadTranslation("en-hi")],
    ];
    for (let index = 0; index < steps.length; index += 1) {
      const [id, run] = steps[index];
      const key = id === "hi-en" || id === "en-hi" ? `translate:${id}` : id;
      const timer = setInterval(() => {
        const sub = ws(key);
        pack.progress = (index + (sub.progress || 0)) / steps.length;
        pack.received = sub.received || 0;
        pack.total = sub.total || 0;
        emit("weights-progress");
      }, 400);
      try {
        await run();
      } finally {
        clearInterval(timer);
      }
    }
    pack.downloading = false;
    pack.progress = 1;
    emit("weights-downloaded");
    return { ok: true };
  })().finally(() => {
    pack.inflight = null;
    pack.downloading = false;
  });
  return pack.inflight;
}

async function translateText(text, direction = "hi-en") {
  const clean = String(text || "").trim();
  if (!clean) return { ok: true, text: "" };
  const dir = direction === "en-hi" ? "en-hi" : "hi-en";
  try {
    if (!engineKindsInstalled(["translate"])) {
      return { ok: false, error: "The translation engine is not installed. Download the Hindi pack in Settings." };
    }
    if (!translationReady(dir)) {
      const label = dir === "hi-en" ? "Hindi to English" : "English to Hindi";
      return { ok: false, error: `The ${label} model is not downloaded. Download the Hindi pack in Settings.` };
    }
    const proc = await ensureTranslateWorker();
    const id = ++translate.seq;
    const reply = await new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (translate.pending.has(id)) {
          translate.pending.delete(id);
          resolve({ ok: false, error: "Translation timed out." });
        }
      }, 180000);
      translate.pending.set(id, {
        resolve: (out) => { clearTimeout(timer); resolve({ ok: true, text: out }); },
        reject: (err) => { clearTimeout(timer); resolve({ ok: false, error: err.message || String(err) }); },
      });
      try {
        proc.stdin.write(JSON.stringify({ id, text: clean, direction: dir, protectEnglish: true }) + "\n");
      } catch (err) {
        clearTimeout(timer);
        translate.pending.delete(id);
        resolve({ ok: false, error: err.message || String(err) });
      }
    });
    return reply;
  } catch (err) {
    return { ok: false, error: err.message || String(err) };
  }
}

async function transcribeFile(filePath) {
  const { port } = await ensureServer();
  const res = await fetch(`http://127.0.0.1:${port}/transcribe-file`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path: filePath }),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "transcribe-file failed");
  return data.text;
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

function status() {
  const active = activeModelId;
  const def = MODELS[active];
  const w = ws(active);
  const models = Object.values(MODELS).filter((m) => !m.hidden && modelEnabled(m.id)).map((m) => {
    const s = ws(m.id);
    return {
      id: m.id,
      title: m.title,
      kind: m.kind || "nemo",
      sizeLabel: m.sizeLabel,
      languages: m.languages,
      languageLabel: m.languageLabel,
      downloaded: weightsDownloaded(m.id),
      downloading: s.downloading,
      progress: s.progress,
      received: s.received,
      total: s.total,
    };
  });
  return {
    id: active,
    active,
    sizeLabel: def.sizeLabel,
    stub: STUB_MODE,
    engine: {
      state: engineInstalled(active) ? "ready" : engine.state,
      step: engine.step,
      error: engine.error,
      log: engine.log.slice(-8),
    },
    weights: {
      downloaded: weightsDownloaded(active),
      downloading: w.downloading,
      progress: w.progress,
      received: w.received,
      total: w.total,
      sizeLabel: def.sizeLabel,
    },
    models,
    translation: translationStatus(),
    hindiPack: (() => {
      const pack = ws("hindi-pack");
      const ready = engineKindsInstalled([...kindsOf("qwen3"), "translate"]) &&
        weightsDownloaded("qwen3") &&
        translationReady("hi-en") &&
        translationReady("en-hi");
      return {
        ready,
        downloading: pack.downloading,
        progress: pack.progress,
        received: pack.received,
        total: pack.total,
        sizeLabel: IS_MAC_ARM ? "~1.5 GB" : "~2.2 GB",
      };
    })(),
    server: {
      running: !!(server.proc && server.port),
      port: server.port,
      device: server.device,
      model: server.modelId,
      route: server.routeId,
    },
  };
}

module.exports = {
  MODELS,
  TRANSLATION_MODELS,
  setNotify,
  status,
  engineInstalled,
  engineKindsInstalled,
  weightsDownloaded,
  installEngine,
  downloadWeights,
  setup,
  setupHindiPack,
  ensureServer,
  stopServer,
  transcribeFile,
  weightsPath,
  isLocalModel,
  setActiveModel,
  translationStatus,
  downloadTranslation,
  translateText,
  stopTranslateWorker,
};
