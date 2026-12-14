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
  apiKey: "",
  cloudModel: "openai/gpt-4o-mini",
};

export function loadSettings() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    return { ...DEFAULT_SETTINGS, ...(raw || {}) };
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
