// OpenRouter access for the notes engine.
//
// Free models change often, so the app never hard-codes a paid model. It keeps
// one "Auto" choice (OpenRouter's own free router) plus three known free
// models, and it can ask OpenRouter for the current free text models.
// Every request first tries the chosen model, then the other free models, so
// one busy provider does not fail the notes.

const BASE = "https://openrouter.ai/api/v1";
const TIMEOUT_MS = 90_000;

// The one switch: these are all free, no credits needed.
export const FREE_MODEL_CHOICES = [
  {
    id: "openrouter/free",
    label: "Auto",
    hint: "OpenRouter picks a free model that is up right now.",
  },
  {
    id: "z-ai/glm-5.3:free",
    label: "GLM 5.3",
    hint: "Strong at long notes and clean sections.",
  },
  {
    id: "google/gemma-4-31b-it:free",
    label: "Gemma 4 31B",
    hint: "Careful with names and numbers.",
  },
  {
    id: "nvidia/nemotron-3-ultra-550b-a55b:free",
    label: "Nemotron 3 Ultra",
    hint: "Large model, good at grouping points.",
  },
];

// Older builds stored a paid model id. Those need credits, which is why they
// failed. Map them to Auto.
const LEGACY_MODELS = new Set([
  "openai/gpt-4o-mini",
  "anthropic/claude-3.5-haiku",
  "google/gemini-flash-1.5",
]);

export function resolveModelId(id) {
  if (!id || LEGACY_MODELS.has(id)) return FREE_MODEL_CHOICES[0].id;
  return id;
}

export function modelLabel(id) {
  const found = FREE_MODEL_CHOICES.find((item) => item.id === id);
  if (found && id !== "openrouter/free") return found.label;
  if (id === "openrouter/free") return "Auto free model";
  return String(id || "free model").replace(":free", "");
}

function headers(apiKey) {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    "HTTP-Referer": "https://ovio.app",
    "X-Title": "Ovio Mobile Notes",
  };
}

async function timedFetch(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function keyProblem(status, detail = "") {
  const text = String(detail || "").toLowerCase();
  if (status === 401 || text.includes("no auth credentials")) {
    return "OpenRouter rejected the key. Copy it again from openrouter.ai/keys and paste all of it.";
  }
  if (status === 402) {
    return "This model needs credits. Free mode uses free models only, so pick Auto or a free model.";
  }
  if (status === 403) return "This key is not allowed to use that model.";
  if (status === 429) return "The free models are busy right now. Try again in a minute.";
  if (status === 404) return "That free model is no longer listed. Pick Auto or refresh the free list.";
  if (status >= 500) return "OpenRouter is having a problem. Try again in a minute.";
  return "";
}

/** True when the key is accepted. Also reports free-tier limits. */
export async function checkOpenRouterKey(apiKey) {
  const key = String(apiKey || "").trim();
  if (!key) return { ok: false, error: "Paste your OpenRouter key first." };
  if (!key.startsWith("sk-or-")) {
    return { ok: false, error: "That does not look like an OpenRouter key. It starts with sk-or-." };
  }
  try {
    const res = await timedFetch(`${BASE}/key`, { headers: headers(key) });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      return { ok: false, error: keyProblem(res.status, detail) || `OpenRouter said no (${res.status}).` };
    }
    const data = await res.json().catch(() => ({}));
    const info = data?.data || {};
    const limit = info.limit;
    const used = info.usage || 0;
    const free = limit === null || limit === undefined || Number(limit) === 0;
    return {
      ok: true,
      label: info.label || "OpenRouter key",
      free,
      limit: limit ?? null,
      used,
      message: free
        ? "Key works. Free models need no credits."
        : `Key works. ${Math.max(0, Number(limit) - Number(used)).toFixed(2)} credits left.`,
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error?.name === "AbortError"
          ? "OpenRouter did not answer in time. Check your connection."
          : "Could not reach OpenRouter. Check your connection.",
    };
  }
}

/**
 * Asks OpenRouter for every free text model on the account's plan.
 * Used by "Refresh free list" in Settings.
 */
export async function discoverFreeModels() {
  try {
    const res = await timedFetch(`${BASE}/models`);
    if (!res.ok) return { models: [], error: `OpenRouter model list failed (${res.status}).` };
    const data = await res.json();
    const models = (data?.data || [])
      .filter((model) => {
        const prompt = Number(model?.pricing?.prompt ?? 1);
        const completion = Number(model?.pricing?.completion ?? 1);
        const inputs = model?.architecture?.input_modalities || ["text"];
        return prompt === 0 && completion === 0 && inputs.includes("text") && model.id !== "openrouter/free";
      })
      .map((model) => ({
        id: model.id,
        label: model.name || model.id.replace(":free", ""),
        hint: `${Math.round((model.context_length || 0) / 1000)}k context`,
      }))
      .sort((a, b) => (b.id.startsWith("z-ai") ? 1 : 0) - (a.id.startsWith("z-ai") ? 1 : 0));
    return { models, error: "" };
  } catch (error) {
    return { models: [], error: "Could not load the free model list. Check your connection." };
  }
}

function modelOrder(preferred, extra = []) {
  const ids = [resolveModelId(preferred)];
  for (const choice of FREE_MODEL_CHOICES) ids.push(choice.id);
  for (const item of extra) ids.push(typeof item === "string" ? item : item.id);
  return [...new Set(ids.filter(Boolean))];
}

async function callOnce({ apiKey, model, system, user, maxTokens, temperature }) {
  const res = await timedFetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: headers(apiKey),
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: Math.min(maxTokens || 1600, 4096),
      messages: [
        ...(system ? [{ role: "system", content: system }] : []),
        { role: "user", content: user },
      ],
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    const error = new Error(keyProblem(res.status, detail) || `OpenRouter error ${res.status}.`);
    error.status = res.status;
    error.retryNext = true;
    throw error;
  }

  const data = await res.json();
  if (data?.error) {
    const error = new Error(data.error.message || "OpenRouter returned an error.");
    error.retryNext = true;
    throw error;
  }
  const text = data?.choices?.[0]?.message?.content;
  if (!text || !String(text).trim()) {
    const error = new Error("The free model returned an empty answer.");
    error.retryNext = true;
    throw error;
  }
  return { text: String(text), model: data?.model || model };
}

/** Runs one prompt, trying the free models in order. */
export async function completeFree({
  apiKey,
  model,
  system,
  user,
  maxTokens = 1600,
  temperature = 0.3,
  extraModels = [],
  onModel,
}) {
  const key = String(apiKey || "").trim();
  if (!key) throw new Error("Add your OpenRouter key in Settings, or switch the notes engine to On-device.");

  const order = modelOrder(model, extraModels);
  const failures = [];

  for (const id of order) {
    try {
      const result = await callOnce({ apiKey: key, model: id, system, user, maxTokens, temperature });
      onModel?.(result.model, id);
      return result.text;
    } catch (error) {
      failures.push(`${id}: ${error.message}`);
      // A bad key or no credits fails on every model: stop early.
      if (error.status === 401 || error.status === 403) break;
    }
  }

  const first = failures[0]?.split(": ").slice(1).join(": ");
  const error = new Error(first || "Every free model failed. Try again in a minute.");
  error.failures = failures;
  throw error;
}
