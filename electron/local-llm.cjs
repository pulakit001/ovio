// In-app local AI notes engine. Owns the runtime and model files directly so
// Ovio never depends on an external daemon or API key for on-device notes.
const { app } = require("electron");
const fs = require("fs");
const path = require("path");

const LOCAL_LLM_MODELS = {
  "qwen2.5-3b": {
    id: "qwen2.5-3b",
    title: "Small · Qwen 2.5 3B",
    description: "Fast and lightweight for quick notes on any machine · 4–8 GB RAM",
    sizeLabel: "~2.0 GB",
    tier: "Small",
    uri: "hf:bartowski/Qwen2.5-3B-Instruct-GGUF:Q4_K_M",
  },
  "qwen3-8b": {
    id: "qwen3-8b",
    title: "Medium · Qwen 3 8B",
    description: "Balanced default — sharp synthesis, strong detail & Hinglish · 8–12 GB RAM",
    sizeLabel: "~5.0 GB",
    tier: "Medium · Default",
    thinking: true,
    uri: "hf:bartowski/Qwen_Qwen3-8B-GGUF:Q4_K_M",
  },
  "qwen3-14b": {
    id: "qwen3-14b",
    title: "Large · Qwen 3 14B",
    description: "Maximum accuracy & exhaustive note coverage · 16–24 GB RAM",
    sizeLabel: "~9.0 GB",
    tier: "Extremely Large",
    thinking: true,
    uri: "hf:bartowski/Qwen_Qwen3-14B-GGUF:Q4_K_M",
  },
};

const DEFAULT_LOCAL_LLM_MODEL = "qwen3-8b";
const downloads = new Map();
let loaded = null;
let generationQueue = Promise.resolve();

function modelsDir() {
  return path.join(app.getPath("userData"), "local-llm-models");
}
function markerPath(id) {
  return path.join(modelsDir(), `${id}.json`);
}
function bundledModelsDir() {
  const res = process.resourcesPath || "";
  return res ? path.join(res, "local-llm-models") : "";
}
function savedModelPath(id) {
  try {
    const userPath = JSON.parse(fs.readFileSync(markerPath(id), "utf8")).path || "";
    if (userPath && fs.existsSync(userPath)) return userPath;
  } catch {}
  try {
    const bDir = bundledModelsDir();
    if (bDir) {
      const marker = path.join(bDir, `${id}.json`);
      if (fs.existsSync(marker)) {
        const meta = JSON.parse(fs.readFileSync(marker, "utf8"));
        const rel = meta.file || path.basename(meta.path || "");
        const candidate = rel ? path.join(bDir, rel) : "";
        if (candidate && fs.existsSync(candidate)) return candidate;
      }
    }
  } catch {}
  return "";
}

function stripReasoning(raw) {
  return String(raw || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<\/?think>/gi, "")
    .trim();
}

async function llamaModule() {
  return import("node-llama-cpp");
}

async function status() {
  return Object.values(LOCAL_LLM_MODELS).map((def) => {
    const file = savedModelPath(def.id);
    const downloaded = !!file && fs.existsSync(file) && fs.statSync(file).size > 50 * 1024 * 1024;
    const bytes = downloaded ? fs.statSync(file).size : 0;
    const active = downloads.get(def.id);
    return {
      ...def,
      downloaded,
      bytes,
      downloading: !!active,
      progress: active?.progress || 0,
      received: active?.received || 0,
      total: active?.total || 0,
      error: active?.error || null,
      active: loaded?.id === def.id,
    };
  });
}

async function downloadModel(id, onProgress = () => {}) {
  if (!LOCAL_LLM_MODELS[id]) throw new Error("Unknown local AI model");
  if (downloads.has(id)) return downloads.get(id).promise;
  const state = { progress: 0, received: 0, total: 0, error: null, promise: null };
  const promise = (async () => {
    try {
      const llama = await llamaModule();
      fs.mkdirSync(modelsDir(), { recursive: true });
      const downloader = await llama.createModelDownloader({
        modelUri: LOCAL_LLM_MODELS[id].uri,
        dirPath: modelsDir(),
        showCliProgress: false,
        onProgress: ({ totalSize, downloadedSize }) => {
          state.total = totalSize || 0;
          state.received = downloadedSize || 0;
          state.progress = state.total ? state.received / state.total : 0;
          onProgress({ id, progress: state.progress, received: state.received, total: state.total });
        },
      });
      const file = await downloader.download();
      fs.writeFileSync(markerPath(id), JSON.stringify({ path: file }), "utf8");
      state.progress = 1;
      onProgress({ id, progress: 1, received: state.total || state.received, total: state.total });
      return file;
    } catch (err) {
      state.error = err.message || String(err);
      throw err;
    } finally {
      downloads.delete(id);
    }
  })();
  state.promise = promise;
  downloads.set(id, state);
  return promise;
}

async function ensureLoaded(id) {
  const modelId = LOCAL_LLM_MODELS[id] ? id : DEFAULT_LOCAL_LLM_MODEL;
  if (loaded?.id === modelId) return loaded;
  const file = savedModelPath(modelId);
  if (!fs.existsSync(file) || fs.statSync(file).size < 50 * 1024 * 1024) {
    throw new Error(`Download ${LOCAL_LLM_MODELS[modelId].title} in Settings before using local AI notes.`);
  }
  if (loaded) {
    try { loaded.context.dispose(); } catch {}
    try { loaded.model.dispose(); } catch {}
    loaded = null;
  }
  const { getLlama } = await llamaModule();
  const llama = await getLlama({ logLevel: "error" });
  const model = await llama.loadModel({ modelPath: file });
  // Prefer 16K context for longer meetings; safely fall back to 8K on lower-RAM machines.
  let context;
  try {
    context = await model.createContext({ contextSize: 16384 });
  } catch {
    context = await model.createContext({ contextSize: 8192 });
  }
  loaded = { id: modelId, llama, model, context };
  return loaded;
}

async function unloadRuntime() {
  const runtime = loaded;
  loaded = null;
  if (!runtime) return;
  try { await runtime.context.dispose(); } catch {}
  try { runtime.model.dispose(); } catch {}
}

async function acquireSequence(modelId) {
  let runtime = await ensureLoaded(modelId);
  if (runtime.context.sequencesLeft < 1) {
    await unloadRuntime();
    runtime = await ensureLoaded(modelId);
  }
  return { runtime, sequence: runtime.context.getSequence() };
}

async function generateOne({ modelId, messages, system, maxTokens = 6144, temperature = 0.25, onToken }) {
  const def = LOCAL_LLM_MODELS[modelId] || LOCAL_LLM_MODELS[DEFAULT_LOCAL_LLM_MODEL];
  const { runtime, sequence } = await acquireSequence(def.id);
  const { LlamaChatSession } = await llamaModule();
  const effectiveSystem = def.thinking
    ? `${system || "You are a helpful note-taking assistant."}\n\nRespond directly with the final polished notes without exposing internal reasoning. /no_think`
    : (system || "You are a helpful note-taking assistant.");
  const session = new LlamaChatSession({
    contextSequence: sequence,
    systemPrompt: effectiveSystem,
    autoDisposeSequence: false,
  });
  try {
    let answer = "";
    let inThink = false;
    let buffer = "";
    const emitClean = (chunk) => {
      if (!onToken || !chunk) return;
      if (!def.thinking) { onToken(chunk); return; }
      buffer += chunk;
      while (buffer.length > 0) {
        if (inThink) {
          const endIdx = buffer.indexOf("</think>");
          if (endIdx === -1) {
            if (buffer.length > 16) buffer = buffer.slice(-16);
            return;
          }
          buffer = buffer.slice(endIdx + 8);
          inThink = false;
        } else {
          const startIdx = buffer.indexOf("<think>");
          if (startIdx === -1) {
            const safeLen = Math.max(0, buffer.length - 8);
            if (safeLen > 0) {
              onToken(buffer.slice(0, safeLen));
              buffer = buffer.slice(safeLen);
            }
            return;
          }
          if (startIdx > 0) onToken(buffer.slice(0, startIdx));
          buffer = buffer.slice(startIdx + 7);
          inThink = true;
        }
      }
    };

    for (const message of messages || []) {
      if (message.role === "assistant") continue;
      answer = await session.prompt(String(message.content || ""), {
        maxTokens: Math.min(Number(maxTokens) || 6144, 8192),
        temperature: Number(temperature) || 0,
        onTextChunk: emitClean,
      });
    }
    if (!inThink && buffer) onToken?.(buffer);
    const cleaned = stripReasoning(answer);
    if (!cleaned) throw new Error("The local model returned an empty response");
    return { text: cleaned, provider: "local", keyName: LOCAL_LLM_MODELS[runtime.id].title };
  } finally {
    try { session.dispose({ disposeSequence: false }); } catch {}
    try { await sequence.dispose(); } catch {}
  }
}

function generate(request) {
  const next = generationQueue.then(
    () => generateOne(request),
    () => generateOne(request),
  );
  generationQueue = next.catch(() => {});
  return next;
}

async function dispose() {
  await generationQueue.catch(() => {});
  await unloadRuntime();
}

module.exports = { LOCAL_LLM_MODELS, DEFAULT_LOCAL_LLM_MODEL, status, downloadModel, generate, dispose };
