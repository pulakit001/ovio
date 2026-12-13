// Bridge to the native speech model.
//
// The installed app runs NVIDIA Parakeet TDT 0.6B v3 (int8 ONNX) through
// sherpa-onnx, on the phone, with no network and no Android speech service.
// The native plugin is "OvioAsr"; it downloads the model once, then streams
// microphone audio through Silero VAD into the recognizer.
//
// This module is the only place that talks to the plugin.

import { registerPlugin } from "@capacitor/core";
import { isNativeApp } from "./speech";

const OvioAsr = registerPlugin("OvioAsr");

export function modelBridgeAvailable() {
  return isNativeApp();
}

export async function getModelStatus() {
  if (!isNativeApp()) return { native: false, downloaded: false };
  try {
    return await OvioAsr.getStatus();
  } catch (error) {
    return { native: true, downloaded: false, error: error?.message || "plugin unavailable" };
  }
}

// Downloads the model (about 670 MB) and reports progress 0..1.
export async function downloadSpeechModel(onProgress = () => {}) {
  const handle = await OvioAsr.addListener("progress", (data) => {
    onProgress({
      fraction: typeof data.fraction === "number" ? data.fraction : null,
      label: data.label || "",
    });
  });
  try {
    return await OvioAsr.download();
  } finally {
    await handle.remove();
  }
}

export async function deleteSpeechModel() {
  return OvioAsr.deleteModel();
}

export async function ensureMicrophone() {
  let permission = await OvioAsr.checkPermissions();
  if (permission.microphone !== "granted") {
    permission = await OvioAsr.requestPermissions();
  }
  return permission.microphone === "granted";
}

// A dictation session backed by the native model.
export function createModelDictation({ onFinal, onInterim, onError, onState, onLog }) {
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

        handles.push(
          await OvioAsr.addListener("partial", (data) => onInterim?.(data.text || ""))
        );
        handles.push(
          await OvioAsr.addListener("final", (data) => {
            const text = String(data.text || "").trim();
            onInterim?.("");
            if (text) onFinal?.(text);
          })
        );
        handles.push(
          await OvioAsr.addListener("error", (data) => onError?.(data.message || "The speech model reported an error."))
        );
        handles.push(
          await OvioAsr.addListener("state", (data) => onLog?.(`Model state: ${data.state}`))
        );

        onLog?.("Loading the speech model (first time takes a few seconds)…");
        await OvioAsr.start();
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
