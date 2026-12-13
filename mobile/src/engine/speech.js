// Mobile speech engine.
//
// The desktop app talks to a Python Parakeet server over a local WebSocket and
// needs a ~2.5 GB model download. A phone cannot run that, so the mobile build
// uses the speech engine the operating system already ships: the browser
// SpeechRecognition API. On Android this is on-device; on iOS Safari it uses
// Apple's speech service. Either way there is no model to download and no
// local server to start.

const Recognition =
  typeof window !== "undefined" &&
  (window.SpeechRecognition || window.webkitSpeechRecognition);

export function speechSupported() {
  return Boolean(Recognition);
}

// Languages the phone engines usually offer. Kept short on purpose — the API
// ignores anything the device does not have.
export const LANGUAGES = [
  { id: "en-US", label: "English (US)" },
  { id: "en-GB", label: "English (UK)" },
  { id: "es-ES", label: "Español" },
  { id: "fr-FR", label: "Français" },
  { id: "de-DE", label: "Deutsch" },
  { id: "hi-IN", label: "हिन्दी" },
  { id: "pt-BR", label: "Português (BR)" },
];

// One dictation session. `onFinal` gets a finished sentence, `onInterim` gets
// the words still being spoken. The engine ends a session on its own after a
// pause, so we restart it while the user still wants to listen.
export function createDictation({ lang = "en-US", onFinal, onInterim, onError, onState } = {}) {
  if (!Recognition) return null;

  let recognition = null;
  let running = false;
  let restarts = 0;

  const build = () => {
    const r = new Recognition();
    r.lang = lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;

    r.onstart = () => {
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
        onError?.("The speech engine lost its connection. Check your network and keep going.");
      } else if (code === "language-not-supported") {
        running = false;
        onState?.("stopped");
        onError?.("This device does not have that language. Pick another one in Settings.");
      }
      // "no-speech" and "aborted" are normal during pauses; ignore them.
    };

    r.onend = () => {
      if (!running) {
        onState?.("stopped");
        return;
      }
      // The engine stops after a silence. Restart it, with a small backoff so
      // a failing engine cannot spin.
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
    start() {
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
    stop() {
      running = false;
      try {
        recognition?.stop();
      } catch {}
      onState?.("stopped");
    },
  };
}
