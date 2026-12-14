import { useCallback, useEffect, useState } from "react";

// Phone settings live in localStorage: a few short values, no secrets beyond
// the optional OpenRouter key, and no main process to hold them.
const KEY = "ovio_mobile_settings";

export const DEFAULT_SETTINGS = {
  theme: "dark",
  lang: "en-US",
  // english-parakeet (built in) or hindi-whisper-medium (a download).
  speechModelId: "english-parakeet",
  notesProvider: "on-device", // "on-device" | "cloud"
  // "detailed" writes themes and full lists; "quick" is short and fast.
  notesDepth: "detailed",
  apiKey: "",
  // All cloud choices are free. Auto lets OpenRouter pick a live free model.
  cloudModel: "openrouter/free",
  // Extra free models found by "Find free models" in Settings.
  freeList: [],
};

// Early builds saved a paid model id. Those need credits, so they failed.
const OLD_CLOUD_MODELS = new Set([
  "openai/gpt-4o-mini",
  "anthropic/claude-3.5-haiku",
  "google/gemini-flash-1.5",
]);

export function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null") || {};
    const settings = { ...DEFAULT_SETTINGS, ...raw };
    if (!settings.cloudModel || OLD_CLOUD_MODELS.has(settings.cloudModel)) {
      settings.cloudModel = "openrouter/free";
    }
    if (!Array.isArray(settings.freeList)) settings.freeList = [];
    return settings;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function useSettings() {
  const [settings, setSettings] = useState(loadSettings);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {}
  }, [settings]);

  const update = useCallback((patch) => {
    setSettings((previous) => ({ ...previous, ...patch }));
  }, []);

  return { settings, update };
}
