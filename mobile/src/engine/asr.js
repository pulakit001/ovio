// Bridge to the native speech models.
//
// Two models live behind this module, and both are inside the APK:
//
//   • "english-parakeet" — NVIDIA Parakeet TDT 0.6B v3 (int8 ONNX) through
//     sherpa-onnx. English, fast, live text.
//   • "hindi-whisper-medium" — Whisper medium (int8 ONNX). It reads Hindi
//     speech and writes English.
//
// The native plugin is "OvioAsr". It streams microphone audio through Silero
// VAD into the chosen recognizer. This module is the only place that talks to
// it.

import { registerPlugin } from "@capacitor/core";
import { isNativeApp } from "./speech";

const OvioAsr = registerPlugin("OvioAsr");

export const DEFAULT_SPEECH_MODEL = "english-parakeet";

// ---------------------------------------------------------------- //
// Model list and downloads
// ---------------------------------------------------------------- //

const modelListeners = new Set();
let wired = false;

async function wire() {
  if (wired || !isNativeApp()) return;
  wired = true;
  try {
    await OvioAsr.addListener("progress", (data) =>
      notify({
        type: "progress",
        target: data.target || "",
        fraction: typeof data.fraction === "number" ? data.fraction : 0,
        label: data.label || "",
      })
    );
    await OvioAsr.addListener("download", (data) =>
      notify({
        type: "state",
        target: data.target || "",
        state: data.state || "",
        message: data.message || "",
      })
    );
  } catch {
    wired = false;
  }
}

function notify(event) {
  for (const listener of modelListeners) {
    try {
      listener(event);
    } catch {}
  }
}

/** One subscription for every model download in the app. */
export function onModelEvent(listener) {
  wire();
  modelListeners.add(listener);
  return () => modelListeners.delete(listener);
}

export function modelBridgeAvailable() {
  return isNativeApp();
}

/** Every speech model, with its size and whether it is on this phone. */
export async function getSpeechModels() {
  if (!isNativeApp()) return { native: false, models: [], error: "" };
  try {
    const status = await OvioAsr.getStatus();
    return { native: true, models: status.models || [], error: "" };
  } catch (error) {
    return { native: true, models: [], error: error?.message || "The speech engine did not answer." };
  }
}

/** Kept for older screens: reports the built-in English model. */
export async function getModelStatus() {
  const { models } = await getSpeechModels();
  const english = models.find((model) => model.builtIn) || models[0];
  return {
    native: isNativeApp(),
    downloaded: Boolean(english?.ready),
    modelName: english?.name || "speech model",
    sizeBytes: english?.sizeBytes || 0,
    models,
  };
}

// Every model is inside the APK now, so a "download" resolves at once.
export async function downloadSpeechModelById(id) {
  try {
    return await OvioAsr.downloadModel({ id });
  } catch {
    return { ready: true, builtIn: true };
  }
}

export async function deleteSpeechModelById(id) {
  // Nothing can be removed: the models are part of the app.
  return { deleted: false, builtIn: true, id };
}

// Older name: the English model needs no download, so this resolves at once.
export async function downloadSpeechModel() {
  return OvioAsr.download();
}

export async function deleteSpeechModel() {
  return OvioAsr.deleteModel({ id: DEFAULT_SPEECH_MODEL });
}

/** Frees the speech model before the notes model loads. */
export async function releaseSpeechEngine() {
  if (!isNativeApp()) return;
  try {
    await OvioAsr.unload();
  } catch {}
}

export async function ensureMicrophone() {
  let permission = await OvioAsr.checkPermissions();
  if (permission.microphone !== "granted") {
    permission = await OvioAsr.requestPermissions();
  }
  return permission.microphone === "granted";
}

// ---------------------------------------------------------------- //
// Dictation
// ---------------------------------------------------------------- //

export function createModelDictation({
  modelId = DEFAULT_SPEECH_MODEL,
  onFinal,
  onInterim,
  onError,
  onState,
  onLog,
}) {
  const handles = [];
  let closed = false;

  const detach = async () => {
    while (handles.length) {
      const handle = handles.pop();
      try {
        await handle.remove();
      } catch {}
    }
  };

  return {
    async start() {
      try {
        const granted = await ensureMicrophone();
        if (!granted) {
          onError?.("Microphone access was denied. Allow the microphone for Ovio in Android settings.");
          onState?.("stopped");
          return;
        }

        handles.push(await OvioAsr.addListener("partial", (data) => onInterim?.(data.text || "")));
        handles.push(
          await OvioAsr.addListener("final", (data) => {
            const text = String(data.text || "").trim();
            onInterim?.("");
            if (text) onFinal?.(text);
          })
        );
        handles.push(
          await OvioAsr.addListener("error", (data) =>
            onError?.(data.message || "The speech model reported an error.")
          )
        );
        handles.push(
          await OvioAsr.addListener("state", (data) => onLog?.(`Model state: ${data.state}`))
        );
        handles.push(await OvioAsr.addListener("info", (data) => onLog?.(data.message || "")));

        onLog?.("Loading the speech model (first time takes a few seconds)…");
        await OvioAsr.start({ modelId });
        onLog?.("Model loaded. Listening.");
      } catch (error) {
        onLog?.(`Start failed: ${error?.message || "unknown error"}`);
        onError?.(error?.message || "Could not start the speech model.");
        onState?.("stopped");
      }
    },
    async stop() {
      if (closed) return;
      closed = true;
      try {
        await OvioAsr.stop();
      } catch {}
      await detach();
      onState?.("stopped");
    },
  };
}
