const OPENROUTER_BASE = "https://openrouter.ai/api/v1";

// Ranked high-capability free models (verified against live OpenRouter catalog),
// falling back gracefully if an upstream free pool is rate-limited.
const MODEL_PRIORITY = [
  { id: "nvidia/nemotron-3-ultra-550b-a55b:free", label: "Nemotron 3 Ultra 550B (Free)", context: 1_000_000, maxOutput: 8192 },
  { id: "z-ai/glm-5.3:free", label: "GLM 5.3 (Free)", context: 1_048_576, maxOutput: 8192 },
  { id: "google/gemma-4-31b-it:free", label: "Gemma 4 31B (Free)", context: 262_144, maxOutput: 8192 },
  { id: "nvidia/nemotron-3.5-lightning:free", label: "Nemotron 3.5 Lightning (Free)", context: 1_000_000, maxOutput: 8192 },
  { id: "openrouter/free", label: "Free Models Router", context: 200_000, maxOutput: 8192 },
];

const OPENROUTER_MODEL_OPTIONS = [
  { id: "auto", label: "Auto — Best available free (Nemotron Ultra → GLM 5.3 → Gemma 4 31B)" },
  { id: "nvidia/nemotron-3-ultra-550b-a55b:free", label: "NVIDIA Nemotron 3 Ultra 550B · Free · 1M ctx" },
  { id: "z-ai/glm-5.3:free", label: "Z.ai GLM 5.3 · Free · 1M ctx" },
  { id: "google/gemma-4-31b-it:free", label: "Google Gemma 4 31B · Free · 262K ctx" },
  { id: "anthropic/claude-sonnet-5", label: "Anthropic Claude Sonnet 5 · Flagship (paid key)" },
  { id: "openai/gpt-5.5", label: "OpenAI GPT-5.5 · Flagship (paid key)" },
  { id: "openrouter/free", label: "OpenRouter Free Router (fallback)" },
];

const REQUEST_TIMEOUT_MS = 120_000;

function textContent(content) {
  if (Array.isArray(content)) {
    return content.map((part) => (typeof part === "string" ? part : part?.text || "")).join("");
  }
  return typeof content === "string" ? content : "";
}

function cleanOutput(content) {
  return textContent(content)
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .trim()
    .replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i, "$1")
    .trim();
}

const RETRYABLE_STATUS = new Set([408, 409, 429, 500, 502, 503, 504]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, options, { retries = 1, baseDelayMs = 1000 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...options, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (res.ok || !RETRYABLE_STATUS.has(res.status)) return res;
      lastErr = new Error(`HTTP ${res.status}`);
      lastErr.status = res.status;
      lastErr.res = res;
    } catch (err) {
      lastErr = err;
    }
    if (attempt < retries) await sleep(baseDelayMs * 2 ** attempt);
  }
  throw lastErr;
}

function providerError(status, raw = "") {
  if (status === 429) {
    return "OpenRouter model pool is busy (429).";
  }
  try {
    const message = JSON.parse(raw)?.error?.message;
    if (message) return `OpenRouter error ${status}: ${String(message).slice(0, 240)}`;
  } catch {}
  return `OpenRouter error ${status}`;
}

function resolveModelChain(preferred) {
  const clean = String(preferred || "").trim();
  if (!clean || clean === "auto") return MODEL_PRIORITY;
  const known = MODEL_PRIORITY.find((m) => m.id === clean);
  const head = known || { id: clean, label: clean, context: 200_000, maxOutput: 8192 };
  return [head, ...MODEL_PRIORITY.filter((m) => m.id !== clean)];
}

async function openrouterChat(apiKey, messages, { system, maxTokens = 8192, temperature = 0.25, model } = {}) {
  if (!apiKey) throw new Error("Missing OpenRouter API key");
  const modelDef = model || MODEL_PRIORITY[0];

  const body = {
    model: modelDef.id,
    messages: [...(system ? [{ role: "system", content: system }] : []), ...messages],
    temperature,
    max_tokens: Math.min(maxTokens, modelDef.maxOutput || 8192),
  };

  let res;
  try {
    res = await fetchWithRetry(`${OPENROUTER_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://ovio.app",
        "X-Title": "Ovio Meeting Notes",
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    if (err && err.status && err.res) {
      const text = await err.res.text().catch(() => "");
      throw new Error(`${providerError(err.status, text)}`);
    }
    throw new Error(`OpenRouter request failed: ${err?.message || err}`);
  }

  if (!res.ok) {
    const err = await res.text();
    throw new Error(providerError(res.status, err));
  }

  const data = await res.json();
  if (data.error) throw new Error(`OpenRouter error: ${data.error.message || JSON.stringify(data.error)}`);
  const text = cleanOutput(data.choices?.[0]?.message?.content);
  if (!text) throw new Error(`${modelDef.id} returned an empty response`);
  return { text, modelLabel: modelDef.label || modelDef.id };
}

async function openrouterChatWithRetry(apiKeys, messages, opts = {}) {
  const keys = (apiKeys || []).filter((k) => k && k.key);
  if (keys.length === 0) {
    throw new Error(
      (apiKeys || []).length > 0
        ? "OpenRouter keys are saved but their values could not be read — re-add the key in Settings"
        : "No active OpenRouter API keys configured"
    );
  }
  const chain = resolveModelChain(opts.openrouterModel);
  const errors = [];
  for (const modelDef of chain) {
    for (const k of keys) {
      try {
        const result = await openrouterChat(k.key, messages, { ...opts, model: modelDef });
        return { text: result.text, provider: "openrouter", keyName: `OpenRouter · ${result.modelLabel}` };
      } catch (err) {
        errors.push(`${modelDef.id}: ${err.message}`);
      }
    }
  }
  throw new Error(errors.slice(0, 3).join("\n"));
}

export { openrouterChat, openrouterChatWithRetry, OPENROUTER_BASE, MODEL_PRIORITY, OPENROUTER_MODEL_OPTIONS };
