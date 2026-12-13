// Mobile speech engine.
//
// Two paths, because the phone app and the browser do not have the same
// engine:
//
//   • In the installed Android app (Capacitor WebView) there is no Web Speech
//     API, so we call Android's own SpeechRecognizer through the
//     @capacitor-community/speech-recognition plugin.
//   • In a normal browser the Web Speech API is used directly.
//
// Android notes that shaped this file:
//   – With partialResults on, the plugin resolves start() at once. A later
//     recognition error then has no way to reach JavaScript (the call is
//     already resolved and the plugin sends no error event). So the app needs
//     its own watchdog, and a manual "system dictation" fallback.
//   – onEndOfSpeech fires before onResults. Restarting on that event destroys
//     the recognizer and loses the sentence. Restarts are therefore delayed.

const WebRecognition =
  typeof window !== "undefined" &&
  (window.SpeechRecognition || window.webkitSpeechRecognition);

export function isNativeApp() {
  return Boolean(typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.());
}

export function speechSupported() {
  return isNativeApp() || Boolean(WebRecognition);
}

let pluginPromise = null;
function nativePlugin() {
  if (!pluginPromise) {
    pluginPromise = import("@capacitor-community/speech-recognition").then(
      (module) => module.SpeechRecognition
    );
  }
  return pluginPromise;
}

export const LANGUAGES = [
  { id: "en-US", label: "English (US)" },
  { id: "en-GB", label: "English (UK)" },
  { id: "es-ES", label: "Español" },
  { id: "fr-FR", label: "Français" },
  { id: "de-DE", label: "Deutsch" },
  { id: "hi-IN", label: "हिन्दी" },
  { id: "pt-BR", label: "Português (BR)" },
];

// ---------- Android speech service (installed app) ----------

const RESTART_DELAY_MS = 900;

function createNativeDictation({ lang, onFinal, onInterim, onError, onState, onLog }) {
  const log = (message) => onLog?.(message);
  let plugin = null;
  let partialListener = null;
  let stateListener = null;
  let current = "";
  let stopped = false;
  let restartTimer = null;
  let anyText = false;

  const commit = () => {
    const text = current.trim();
    current = "";
    onInterim?.("");
    if (text) onFinal?.(text);
  };

  const begin = async () => {
    try {
      await plugin.start({
        language: lang,
        maxResults: 1,
        partialResults: true,
        popup: false,
      });
      log("Listening. Speak now.");
    } catch (error) {
      const message = error?.message || "The speech service refused to start.";
      log(`Start failed: ${message}`);
      onError?.(message);
      onState?.("stopped");
    }
  };

  // Android ends the recognizer at every pause. Wait for the final result
  // first, then start again. A delayed restart cannot destroy the recognizer
  // that still has the sentence in hand.
  const scheduleRestart = () => {
    if (stopped || restartTimer) return;
    restartTimer = setTimeout(async () => {
      restartTimer = null;
      if (stopped) return;
      try {
        const { listening } = await plugin.isListening();
        if (listening) return;
      } catch {}
      await begin();
    }, RESTART_DELAY_MS);
  };

  return {
    async start() {
      try {
        plugin = await nativePlugin();
        const { available } = await plugin.available();
        log(`Speech service available: ${available ? "yes" : "no"}`);
        if (!available) {
          onState?.("stopped");
          onError?.(
            "Android reports no speech service on this phone. Install or enable Google speech, or use System dictation below."
          );
          return;
        }

        let permission = await plugin.checkPermissions();
        log(`Microphone permission: ${permission.speechRecognition}`);
        if (permission.speechRecognition !== "granted") {
          permission = await plugin.requestPermissions();
          log(`After request: ${permission.speechRecognition}`);
        }
        if (permission.speechRecognition !== "granted") {
          onState?.("stopped");
          onError?.("Microphone access was denied. Allow the microphone for Ovio in Android settings.");
          return;
        }

        partialListener = await plugin.addListener("partialResults", (data) => {
          const text = String(data?.matches?.[0] || "").trim();
          if (!text) return;
          anyText = true;
          // A partial that does not extend the previous one means a new
          // sentence started: the old one is finished.
          if (current && !text.startsWith(current)) commit();
          current = text;
          onInterim?.(text);
        });

        stateListener = await plugin.addListener("listeningState", (data) => {
          if (data?.status === "started") {
            log("Microphone is live.");
            return;
          }
          if (data?.status === "stopped") scheduleRestart();
        });

        await begin();
        onState?.("listening");
      } catch (error) {
        const message = error?.message || "Could not start the phone's speech service.";
        log(`Failed: ${message}`);
        onState?.("stopped");
        onError?.(message);
      }
    },
    async stop() {
      stopped = true;
      if (restartTimer) clearTimeout(restartTimer);
      restartTimer = null;
      commit();
      try {
        await plugin?.stop();
        await partialListener?.remove();
        await stateListener?.remove();
      } catch {}
      log(anyText ? "Stopped." : "Stopped. No words were heard.");
      onState?.("stopped");
    },
  };
}

// One-shot dictation through Android's own mic dialog. This is the reliable
// fallback: it uses the same service that the phone's keyboard uses.
export async function dictateOnce(lang = "en-US") {
  const plugin = await nativePlugin();
  const result = await plugin.start({
    language: lang,
    maxResults: 1,
    partialResults: false,
    popup: true,
    prompt: "Speak now",
  });
  return String(result?.matches?.[0] || "").trim();
}

// Everything the app needs to explain a failure on a phone we cannot see.
export async function nativeDiagnostics() {
  if (!isNativeApp()) return { native: false };
  try {
    const plugin = await nativePlugin();
    const { available } = await plugin.available();
    let permission = { speechRecognition: "unknown" };
    try {
      permission = await plugin.checkPermissions();
    } catch {}
    let listening = false;
    try {
      listening = (await plugin.isListening()).listening;
    } catch {}
    return { native: true, available, permission: permission.speechRecognition, listening };
  } catch (error) {
    return { native: true, error: error?.message || "plugin load failed" };
  }
}

// ---------- browser speech engine ----------

function createWebDictation({ lang, onFinal, onInterim, onError, onState }) {
  let recognition = null;
  let running = false;
  let restarts = 0;

  const build = () => {
    const r = new WebRecognition();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;

    r.onstart = () => onState?.("listening");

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
        onError?.("The speech engine lost its connection. Check your network and keep going.");
      } else if (code === "language-not-supported") {
        running = false;
        onState?.("stopped");
        onError?.("This device does not have that language. Pick another one in Settings.");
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
        onError?.("The speech engine kept stopping. Stop and start the recording again.");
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
  const lang = options.lang || "en-US";
  if (isNativeApp()) return createNativeDictation({ ...options, lang });
  if (!WebRecognition) return null;
  return createWebDictation({ ...options, lang });
}
