// Mobile speech engine.
//
// Two paths, because the phone app and the browser do not have the same
// engine:
//
//   • In the installed Android app (Capacitor WebView) there is no Web Speech
//     API, so we call Android's own SpeechRecognizer through the
//     @capacitor-community/speech-recognition plugin. The plugin streams
//     partial text; this module turns those partials into finished lines.
//   • In a normal browser the Web Speech API is used directly (Chrome on
//     Android, Safari on iOS).
//
// Either way the speech runs on the device. No model download, no server.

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

function createNativeDictation({ lang, onFinal, onInterim, onError, onState }) {
  let partialListener = null;
  let stateListener = null;
  let current = "";
  let stopped = false;
  let restarting = false;

  const commit = () => {
    const text = current.trim();
    current = "";
    onInterim?.("");
    if (text) onFinal?.(text);
  };

  const listen = async () => {
    const SpeechRecognition = await nativePlugin();
    partialListener = await SpeechRecognition.addListener("partialResults", (data) => {
      const text = String(data?.matches?.[0] || "").trim();
      if (!text) return;
      // A partial that does not extend the previous one means the speaker
      // paused: the old line is finished, the new one starts.
      if (current && !text.startsWith(current)) {
        commit();
      }
      current = text;
      onInterim?.(text);
    });

    stateListener = await SpeechRecognition.addListener("listeningState", async (data) => {
      // Android ends the recognizer after each utterance. Start it again while
      // the user still wants to record.
      if (data?.status === "stopped" && !stopped && !restarting) {
        restarting = true;
        try {
          current = "";
          await SpeechRecognition.start({
            language: lang,
            maxResults: 1,
            partialResults: true,
            popup: false,
          });
        } catch {
          /* the permission or the service went away; stop cleanly */
        } finally {
          restarting = false;
        }
      }
    });

    await SpeechRecognition.start({
      language: lang,
      maxResults: 1,
      partialResults: true,
      popup: false,
    });
    onState?.("listening");
  };

  return {
    async start() {
      try {
        const SpeechRecognition = await nativePlugin();
        const { available } = await SpeechRecognition.available();
        if (!available) {
          onState?.("stopped");
          onError?.("This phone has no speech service installed. You can still paste a transcript.");
          return;
        }
        let permission = await SpeechRecognition.checkPermissions();
        if (permission.speechRecognition !== "granted") {
          permission = await SpeechRecognition.requestPermissions();
        }
        if (permission.speechRecognition !== "granted") {
          onState?.("stopped");
          onError?.("Microphone access was denied. Allow it in Android settings, then try again.");
          return;
        }
        await listen();
      } catch (error) {
        onState?.("stopped");
        onError?.(error?.message || "Could not start the phone's speech service.");
      }
    },
    async stop() {
      stopped = true;
      commit();
      try {
        const SpeechRecognition = await nativePlugin();
        await SpeechRecognition.stop();
        await partialListener?.remove();
        await stateListener?.remove();
      } catch {}
      onState?.("stopped");
    },
  };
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
