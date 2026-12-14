// Speech engines.
//
//   • Installed Android app: a real on-device model (NVIDIA Parakeet TDT 0.6B
//     v3, int8 ONNX) runs inside the app through sherpa-onnx. The bridge lives
//     in ./asr.js. No Android speech service, no network while recording.
//   • Browser: the browser speech engine (Web Speech API) is used instead.
//
// The rest of the app only sees createDictation().

import { isNativeApp } from "./platform";
import { createModelDictation } from "./asr";

export { isNativeApp };

const WebRecognition =
  typeof window !== "undefined" &&
  (window.SpeechRecognition || window.webkitSpeechRecognition);

export function speechSupported() {
  return isNativeApp() || Boolean(WebRecognition);
}

// Languages for the browser engine. The native model handles English with
// punctuation; it does not take a language setting.
export const LANGUAGES = [
  { id: "en-US", label: "English (US)" },
  { id: "en-GB", label: "English (UK)" },
  { id: "es-ES", label: "Español" },
  { id: "fr-FR", label: "Français" },
  { id: "de-DE", label: "Deutsch" },
  { id: "hi-IN", label: "हिन्दी" },
  { id: "pt-BR", label: "Português (BR)" },
];

function createWebDictation({ lang, onFinal, onInterim, onError, onState, onLog }) {
  let recognition = null;
  let running = false;
  let restarts = 0;

  const build = () => {
    const r = new WebRecognition();
    r.lang = lang || "en-US";
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;

    r.onstart = () => {
      onLog?.("Browser speech engine is listening.");
      onState?.("listening");
    };

    r.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = String(result[0]?.transcript || "").trim();
        if (!text) continue;
        if (result.isFinal) onFinal?.(text);
        else interim += `${text} `;
      }
      onInterim?.(interim.trim());
    };

    r.onerror = (event) => {
      const code = event?.error;
      if (code === "not-allowed" || code === "service-not-allowed") {
        running = false;
        onState?.("stopped");
        onError?.("Microphone access was denied. Allow the microphone in your browser settings, then try again.");
      } else if (code === "audio-capture") {
        running = false;
        onState?.("stopped");
        onError?.("No microphone was found on this device.");
      } else if (code === "network") {
        onError?.("The browser speech engine lost its connection.");
      } else if (code === "language-not-supported") {
        running = false;
        onState?.("stopped");
        onError?.("This browser does not have that language. Pick another one in Settings.");
      }
    };

    r.onend = () => {
      if (!running) {
        onState?.("stopped");
        return;
      }
      restarts += 1;
      if (restarts > 200) {
        running = false;
        onState?.("stopped");
        onError?.("The speech engine kept stopping. Stop and start again.");
        return;
      }
      try {
        r.start();
      } catch {
        onState?.("stopped");
      }
    };

    return r;
  };

  return {
    async start() {
      running = true;
      restarts = 0;
      recognition = build();
      try {
        recognition.start();
      } catch {
        running = false;
        onError?.("Could not start the microphone. Tap record again.");
      }
    },
    async stop() {
      running = false;
      try {
        recognition?.stop();
      } catch {}
      onState?.("stopped");
    },
  };
}

export function createDictation(options = {}) {
  if (isNativeApp()) return createModelDictation(options);
  if (!WebRecognition) return null;
  return createWebDictation(options);
}
