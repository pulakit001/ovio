import { useCallback, useEffect, useRef, useState } from "react";
import { useSettings } from "../context/SettingsContext";
import { localLlmChat } from "../services/localLlm";
import { completeWithFallback } from "../services/ai";

const SAMPLE_RATE = 16000;
const STOP_FLUSH_TIMEOUT_MS = 1400;

function readsAsEnglish(lang, text) {
  const base = String(lang || "").toLowerCase().split(/[-_]/)[0];
  if (base === "en") return true;
  if (base && base !== "latin" && base !== "und") return false;
  if (!base) return !/[^\x00-\x7F]/.test(String(text || ""));
  return false;
}

function hasDevanagari(text) {
  return /[\u0900-\u097F]/.test(String(text || ""));
}

export default function useTranscription() {
  const { settings, getActiveOpenRouterKeys } = useSettings();
  const accuracyRef = useRef(70);
  accuracyRef.current = settings?.transcription?.accuracy ?? 70;
  const languageRef = useRef("auto");
  languageRef.current = settings?.transcription?.languageByModel?.[settings?.localSttModel || "parakeet"] || "auto";

  const [transcript, setTranscript] = useState([]);
  const [interim, setInterim] = useState("");
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [error, setError] = useState("");
  const [activeEngine, setActiveEngine] = useState(null);
  const [enginePending, setEnginePending] = useState(false);

  const englishRef = useRef(true);
  englishRef.current = settings?.transcription?.englishOutput !== false;
  const llmRef = useRef({ id: "", ready: false });
  const queueRef = useRef(Promise.resolve());

  const streamRef = useRef(null);
  const contextRef = useRef(null);
  const processorRef = useRef(null);
  const socketRef = useRef(null);
  const pendingRef = useRef([]);

  // Track the exact live hypothesis text/language so pausing NEVER drops text.
  const interimRef = useRef("");
  const lastLangRef = useRef("");
  const lastCommittedRef = useRef("");
  const flushTimerRef = useRef(null);
  const stopResolverRef = useRef(null);

  const setInterimSafe = useCallback((text, lang, onScriptSwitch) => {
    const value = String(text || "");
    const prev = interimRef.current.trim();
    const prevLang = lastLangRef.current;
    // If a live partial abruptly switches from Hindi/Devanagari to Latin/English
    // before the server emitted a `final`, commit the previous segment first so
    // the earlier language paragraph NEVER disappears.
    if (
      onScriptSwitch &&
      prev.length >= 4 &&
      value.trim().length >= 3 &&
      hasDevanagari(prev) &&
      !hasDevanagari(value)
    ) {
      onScriptSwitch(prev, prevLang || "hi");
    }
    interimRef.current = value;
    if (lang !== undefined) lastLangRef.current = lang || "";
    setInterim(value);
  }, []);

  const clearInterim = useCallback(() => {
    interimRef.current = "";
    lastLangRef.current = "";
    setInterim("");
  }, []);

  const append = useCallback((text) => {
    const clean = String(text || "").trim();
    if (!clean) return;
    setTranscript((previous) => {
      // Avoid duplicate append if the server's final matches an already-committed snapshot.
      const prevLast = previous.length > 0 ? String(previous[previous.length - 1]?.text || "").trim() : "";
      if (prevLast && prevLast.toLowerCase() === clean.toLowerCase()) return previous;
      lastCommittedRef.current = clean;
      return [
        ...previous,
        {
          time: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
          text: clean,
        },
      ];
    });
  }, []);

  const stopAudioCapture = useCallback(() => {
    try { processorRef.current?.disconnect(); } catch {}
    processorRef.current = null;
    try { contextRef.current?.close(); } catch {}
    contextRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    pendingRef.current = [];
  }, []);

  const cleanup = useCallback(() => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    try { socketRef.current?.close(); } catch {}
    socketRef.current = null;
    stopAudioCapture();
    if (stopResolverRef.current) {
      const done = stopResolverRef.current;
      stopResolverRef.current = null;
      done();
    }
  }, [stopAudioCapture]);

  const toEnglish = useCallback(async (text, lang) => {
    const clean = String(text || "").trim();
    if (!clean) return "";
    const stripThink = (raw) =>
      String(raw || "")
        .replace(/<think>[\s\S]*?<\/think>/gi, "")
        .replace(/^\s*\/no_think\s*/i, "")
        .trim()
        .replace(/^["'\u201c](.*)["'\u201d]$/, "$1")
        .trim();

    const languageLine = lang && !["latin", "und"].includes(String(lang).toLowerCase())
      ? ` The detected source language is ${lang}.`
      : "";
    const system =
      "You are an accurate real-time translator for spoken transcripts." +
      languageLine +
      " Translate the Hindi (or mixed Hindi-English/Hinglish) text into clear, natural, faithful English." +
      " Rules:\n" +
      "- Preserve exact meaning, tone, names, brand names, technical terms, and numbers.\n" +
      "- Keep words that were already spoken in English unchanged.\n" +
      "- Do NOT hallucinate, summarize, add commentary, or substitute unrelated phrases.\n" +
      "- Output ONLY the final English translation, with no quotes or labels.";

    const STRONG_LOCAL = ["qwen3-14b", "qwen3-8b"];
    const api = window.electronAPI?.localLlm;
    const activeId = settings?.localLlmModel || "qwen3-8b";
    let localReady = false;
    let strongLocal = false;

    if (api?.generate) {
      if (llmRef.current.id !== activeId) {
        const models = await api.status?.().catch(() => []);
        const entry = Array.isArray(models) ? models.find((model) => model.id === activeId) : null;
        llmRef.current = { id: activeId, ready: !!entry?.downloaded };
      }
      localReady = llmRef.current.ready;
      strongLocal = localReady && STRONG_LOCAL.includes(activeId);
    }

    // 1. Prefer a strong local LLM (7B–30B) — far more accurate on Hindi/Hinglish.
    if (strongLocal && api?.generate) {
      try {
        const out = await localLlmChat(activeId, [
          { role: "system", content: system },
          { role: "user", content: clean },
        ], { maxTokens: 600, temperature: 0.1 });
        const translated = stripThink(typeof out === "string" ? out : out?.text);
        if (translated) return translated;
      } catch {}
    }

    // 2. If cloud keys are configured, use the strong OpenRouter model chain.
    const keys = getActiveOpenRouterKeys?.() || [];
    if (keys.length) {
      try {
        const res = await completeWithFallback(keys, [
          { role: "system", content: system },
          { role: "user", content: clean },
        ], { aiProvider: "cloud", openrouterModel: settings?.openrouterModel, maxTokens: 600, temperature: 0.1 });
        const translated = stripThink(res?.text);
        if (translated) return translated;
      } catch {}
    }

    // 3. Dedicated offline NLLB-200 translator if the Hindi pack is downloaded.
    const translator = window.electronAPI?.parakeetAPI?.translate;
    if (translator && (hasDevanagari(clean) || String(lang || "").toLowerCase().startsWith("hi"))) {
      try {
        const res = await translator(clean, "hi-en");
        const out = String(res?.text || "").trim();
        if (res?.ok && out && out !== clean) return out;
      } catch {}
    }

    // 4. Fallback to smaller downloaded local LLM (e.g., qwen2.5-3b).
    if (localReady && !strongLocal && api?.generate) {
      try {
        const out = await localLlmChat(activeId, [
          { role: "system", content: system },
          { role: "user", content: clean },
        ], { maxTokens: 600, temperature: 0.1 });
        const translated = stripThink(typeof out === "string" ? out : out?.text);
        if (translated) return translated;
      } catch {}
    }

    return "";
  }, [settings?.localLlmModel, settings?.openrouterModel, getActiveOpenRouterKeys]);

  const settle = useCallback((text, lang) => {
    const clean = String(text || "").trim();
    if (!clean) return;
    const pinned = languageRef.current;
    if (!englishRef.current || pinned === "en" || readsAsEnglish(lang, clean)) {
      append(clean);
      return;
    }
    queueRef.current = queueRef.current
      .then(() => toEnglish(clean, lang))
      .then((translated) => append(translated || clean))
      .catch(() => append(clean));
  }, [append, toEnglish]);

  const stop = useCallback(async () => {
    // Capture live processing text BEFORE closing anything so it can never vanish.
    const snapshotText = interimRef.current.trim();
    const snapshotLang = lastLangRef.current;

    // Immediately stop capturing new microphone audio and reflect paused state.
    stopAudioCapture();
    setIsTranscribing(false);
    setActiveEngine(null);
    setEnginePending(false);

    const sock = socketRef.current;
    if (!sock || sock.readyState !== WebSocket.OPEN) {
      if (snapshotText) {
        settle(snapshotText, snapshotLang);
        clearInterim();
      }
      cleanup();
      return;
    }

    let gotFinal = false;
    const finalize = () => {
      if (flushTimerRef.current) {
        clearTimeout(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      try { sock.close(); } catch {}
      if (socketRef.current === sock) socketRef.current = null;
      // Preserve the exact in-progress text if the server didn't emit a final frame.
      if (!gotFinal) {
        const fallback = interimRef.current.trim() || snapshotText;
        if (fallback) settle(fallback, lastLangRef.current || snapshotLang);
      }
      clearInterim();
      if (stopResolverRef.current) {
        const done = stopResolverRef.current;
        stopResolverRef.current = null;
        done();
      }
    };

    const prevOnMessage = sock.onmessage;
    sock.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        if (message.type === "partial" && message.text) {
          setInterimSafe(message.text, message.lang);
        }
        if (message.type === "final") {
          gotFinal = true;
          if (String(message.text || "").trim()) {
            settle(message.text, message.lang);
          } else if (snapshotText) {
            settle(snapshotText, snapshotLang);
          }
          clearInterim();
          return;
        }
        if (message.type === "stopped") {
          finalize();
          return;
        }
      } catch {}
      prevOnMessage?.(event);
    };

    await new Promise((resolve) => {
      stopResolverRef.current = resolve;
      flushTimerRef.current = setTimeout(finalize, STOP_FLUSH_TIMEOUT_MS);
      try {
        sock.send(JSON.stringify({ type: "stop" }));
      } catch {
        finalize();
      }
    });
  }, [clearInterim, cleanup, setInterimSafe, settle, stopAudioCapture]);

  const start = useCallback(async () => {
    if (isTranscribing) return;
    // Cancel any leftover flush socket from a previous rapid pause/resume.
    cleanup();
    setError("");
    setEnginePending(true);
    try {
      const endpoint = await window.electronAPI?.parakeetAPI?.ensureServer?.();
      if (!endpoint?.port) throw new Error("Set up a local model in Settings before recording.");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { sampleRate: SAMPLE_RATE, channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      const context = new AudioContext({ sampleRate: SAMPLE_RATE });
      contextRef.current = context;
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      const socket = new WebSocket(`ws://127.0.0.1:${endpoint.port}/stream`);
      socket.binaryType = "arraybuffer";
      socketRef.current = socket;
      socket.onopen = () => {
        socket.send(JSON.stringify({ type: "start", accuracy: accuracyRef.current, language: languageRef.current }));
        pendingRef.current.forEach((chunk) => socket.send(chunk.buffer));
        pendingRef.current = [];
        setEnginePending(false);
        setActiveEngine(settings?.localSttModel || "parakeet");
        setIsTranscribing(true);
      };
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === "partial") setInterimSafe(message.text || "", message.lang, settle);
          if (message.type === "final") {
            settle(message.text, message.lang);
            clearInterim();
          }
          if (message.type === "error") {
            setError(message.message || "The local model could not transcribe this audio.");
          }
        } catch {}
      };
      socket.onerror = () => setError("Local transcription connection failed. Check Local model in Settings.");
      processor.onaudioprocess = (event) => {
        const chunk = new Float32Array(event.inputBuffer.getChannelData(0));
        if (socket.readyState === WebSocket.OPEN) socket.send(chunk.buffer);
        else if (pendingRef.current.length < 120) pendingRef.current.push(chunk);
      };
      source.connect(processor);
      processor.connect(context.destination);
    } catch (err) {
      cleanup();
      setEnginePending(false);
      setError(
        err.name === "NotAllowedError"
          ? "Microphone access was denied — allow it to enable transcription."
          : (err.message || "Unable to start transcription.")
      );
    }
  }, [cleanup, clearInterim, isTranscribing, setInterimSafe, settle, settings?.localSttModel]);

  useEffect(() => () => cleanup(), [cleanup]);

  return { transcript, setTranscript, interim, isTranscribing, error, activeEngine, enginePending, start, stop, clearInterim };
}
