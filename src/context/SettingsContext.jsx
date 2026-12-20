import { createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { DEFAULT_CUSTOMIZATION, normalizeCustomization, normalizeTranscription } from "../ui/customization";
import { normalizeAiBehavior } from "../services/aiPrompts";

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(null);
  const [actualKeys, setActualKeys] = useState({ openrouterKeys: [] });
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      if (window.settingsAPI) {
        const s = await window.settingsAPI.get();
        const plain = await window.settingsAPI.getPlain();
        setSettings({
          mode: s.mode || "local",
          localSttModel: s.localSttModel || "parakeet",
          onboardingComplete: !!s.onboardingComplete,
          onboardingSkipped: !!s.onboardingSkipped,
          openrouterKeys: s.openrouterKeys || [],
          aiProvider: s.aiProvider || "cloud",
          localLlmModel: s.localLlmModel || "qwen3-8b",
          animations: s.animations || "full",
          theme: s.theme || "light",
          customization: normalizeCustomization(s.customization || DEFAULT_CUSTOMIZATION),
          aiBehavior: normalizeAiBehavior(s.aiBehavior),
          transcription: normalizeTranscription(s.transcription),
          legalVersion: s.legalVersion || 1,
          userName: s.userName || "",
          tourComplete: !!s.tourComplete,
          usageStats: s.usageStats !== false,
        });
        setActualKeys({
          openrouterKeys: plain.openrouterKeys || [],
        });
      } else {
        setSettings({
          mode: "local",
          localSttModel: "parakeet",
          onboardingComplete: true,
          onboardingSkipped: false,
          openrouterKeys: [],
          aiProvider: "cloud",
          localLlmModel: "qwen3-8b",
          usageStats: true,
          theme: "light",
          customization: normalizeCustomization(DEFAULT_CUSTOMIZATION),
          aiBehavior: normalizeAiBehavior(),
          transcription: normalizeTranscription(),
        });
      }
    } catch (e) {
      setSettings({
        mode: "local",
        localSttModel: "parakeet",
        onboardingComplete: true,
        onboardingSkipped: false,
        openrouterKeys: [],
        aiProvider: "cloud",
        localLlmModel: "qwen3-8b",
        usageStats: true,
        theme: "light",
        customization: normalizeCustomization(DEFAULT_CUSTOMIZATION),
        aiBehavior: normalizeAiBehavior(),
        transcription: normalizeTranscription(),
      });
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const update = useCallback(
    async (patch) => {
      if (window.settingsAPI) {
        const res = await window.settingsAPI.update(patch);
        if (!res || res.ok === false) throw new Error(res?.error || "Failed to save settings");
      }
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (patch.aiBehavior) next.aiBehavior = normalizeAiBehavior(patch.aiBehavior);
        if (patch.customization) next.customization = normalizeCustomization(patch.customization);
        if (patch.transcription) next.transcription = normalizeTranscription(patch.transcription);
        return next;
      });
      return true;
    },
    []
  );

  // Only keys with actual (decrypted) key material count as usable — a stored
  // entry whose value could not be decrypted must not be treated as a key.
  const getActiveOpenRouterKeys = useCallback(() => {
    return actualKeys.openrouterKeys.filter((k) => (k.active || k.active === undefined) && k.key);
  }, [actualKeys]);

  const hasAnyKey = useCallback(() => {
    return actualKeys.openrouterKeys.some((k) => k.key);
  }, [actualKeys]);

  return (
    <SettingsContext.Provider
      value={{
        settings,
        loaded,
        loading,
        refresh,
        update,
        getActiveOpenRouterKeys,
        hasAnyKey,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
