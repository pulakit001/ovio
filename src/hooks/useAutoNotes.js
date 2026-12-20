import { useState, useRef, useCallback, useEffect } from "react";
import { generateNotes, generateFolderNotes } from "../services/ai";
import { useSettings } from "../context/SettingsContext";

const DEBOUNCE_MS = 6000;

// Fresh API keys and AI Configure choices are read straight from the main
// process on every run — the React-context copy can go stale if keys or AI
// settings were changed mid-session. AI Configure's language is the single
// source of truth; the transcription language no longer overrides it.
async function fetchKeys(settings) {
  try {
    const plain = await window.settingsAPI.getPlain();
    return {
      openrouterKeys: plain.openrouterKeys || [],
      aiProvider: plain.aiProvider || settings?.aiProvider || "cloud",
      localLlmModel: plain.localLlmModel || settings?.localLlmModel || "qwen3-8b",
      openrouterModel: plain.openrouterModel || settings?.openrouterModel || "auto",
      aiBehavior: plain.aiBehavior || settings?.aiBehavior || {},
    };
  } catch {
    return {
      openrouterKeys: [],
      aiProvider: settings?.aiProvider || "cloud",
      localLlmModel: settings?.localLlmModel || "qwen3-8b",
      openrouterModel: settings?.openrouterModel || "auto",
      aiBehavior: settings?.aiBehavior || {},
    };
  }
}

export default function useAutoNotes(transcript, isTranscribing, noteDraft = "") {
  const { getActiveOpenRouterKeys, settings } = useSettings();
  const [aiNotes, setAiNotes] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  // Live pipeline progress: { stage, part, totalParts, percent } — drives the
  // animated generation UI (stage labels, agent counter, percent bar).
  const [progress, setProgress] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [notesProvider, setNotesProvider] = useState("");
  const [error, setError] = useState("");
  // What aiNotes currently holds: "recording" (single live transcript) or
  // "folder" (ONE combined note from every recording in a subproject).
  const [notesMode, setNotesMode] = useState("recording");

  const timerRef = useRef(null);
  const lastSigRef = useRef("");
  const transcriptRef = useRef(transcript);
  const busyRef = useRef(false);
  const rerunRef = useRef(false);
  const aliveRef = useRef(true);
  const keysRef = useRef({ openrouterKeys: [], aiProvider: "cloud", localLlmModel: "qwen3-8b" });
  const runRef = useRef(null);
  // When set, generation builds ONE combined note from these recordings
  // instead of the live single transcript: { label, recordings: [...] }.
  const folderSourceRef = useRef(null);
  // Free-form notes written during the session ride along to every run.
  const draftRef = useRef("");

  transcriptRef.current = transcript;
  draftRef.current = noteDraft || "";
  keysRef.current = {
    openrouterKeys: [],
    aiProvider: settings?.aiProvider || "cloud",
    localLlmModel: settings?.localLlmModel || "qwen3-8b",
  };

  const run = useCallback(async () => {
    keysRef.current = await fetchKeys(settings);
    if (busyRef.current) {
      rerunRef.current = true;
      return;
    }
    const folderSource = folderSourceRef.current;
    if (!folderSource && transcriptRef.current.length === 0 && !draftRef.current.trim()) return;

    busyRef.current = true;
    setIsGenerating(true);
    setProgress(null);
    setError("");
    try {
      const result = folderSource
        ? await generateFolderNotes(keysRef.current, folderSource.recordings, (p) => {
            if (aliveRef.current) setProgress(p);
          })
        : await generateNotes(keysRef.current, transcriptRef.current, (p) => {
            if (aliveRef.current) setProgress(p);
          }, draftRef.current);
      if (!aliveRef.current) return;
      const text = typeof result === "string" ? result : result?.text || "";
      setAiNotes(text);
      setNotesProvider(typeof result === "object" ? result?.keyName || result?.provider || "" : "");
      setLastUpdated(Date.now());
    } catch (err) {
      if (aliveRef.current) {
        setError(err.message || "Failed to generate notes");
      }
    } finally {
      busyRef.current = false;
      if (!aliveRef.current) return;
      setProgress(null);
      if (rerunRef.current) {
        rerunRef.current = false;
        // setTimeout, not setImmediate: the renderer runs without Node, so
        // setImmediate is undefined there and threw out of this finally block —
        // which left the notes panel stuck on "Generating" forever.
        setTimeout(() => runRef.current(), 0);
      } else {
        setIsGenerating(false);
      }
    }
  }, [settings]);

  runRef.current = run;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    // Folder mode: the combined note is generated on demand only — never let
    // the per-recording auto-summary clobber it.
    if (folderSourceRef.current) return;
    // Re-run when the transcript grows OR when AI Configure, the provider or
    // the local model changes, so edits on the AI Configure page actually
    // reach the notes immediately.
    const behaviorSig = JSON.stringify({
      aiBehavior: settings?.aiBehavior || {},
      aiProvider: settings?.aiProvider || "cloud",
      localLlmModel: settings?.localLlmModel || "qwen3-8b",
      openrouterModel: settings?.openrouterModel || "auto",
    });
    const sig =
      transcript.map((l) => `${l.time}|${l.text}`).join("\n") +
      `\n--notes--\n${(noteDraft || "").trim()}` +
      `\n--ai--\n${behaviorSig}`;
    if (sig === lastSigRef.current) return;
    lastSigRef.current = sig;

    if (timerRef.current) clearTimeout(timerRef.current);

    if (transcript.length > 0 || (noteDraft || "").trim().length > 0) {
      timerRef.current = setTimeout(() => run(), DEBOUNCE_MS);
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [transcript, noteDraft, run]);

  // Point the panel at one recording's saved notes. Called whenever the open
  // recording changes: without it the previous recording's notes, "Updated …"
  // stamp and model label stayed on screen for the next one, including a brand
  // new empty recording that had no notes at all.
  const loadRecordingNotes = useCallback((rec) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    folderSourceRef.current = null;
    lastSigRef.current = "";
    busyRef.current = false;
    rerunRef.current = false;
    setNotesMode("recording");
    setAiNotes(rec?.aiNotes || "");
    setNotesProvider(rec?.aiNotes ? rec?.aiNotesProvider || "" : "");
    setLastUpdated(rec?.aiNotes ? rec?.aiNotesUpdatedAt || null : null);
    setError("");
    setProgress(null);
    setIsGenerating(false);
  }, []);

  // Kick off ONE combined note for a whole subproject. recordings: array of
  // { label, transcript, notes, aiNotes }.
  const startFolderNotes = (recordings, label = "Folder") => {
    folderSourceRef.current = { label, recordings };
    setNotesMode("folder");
    setError("");
    if (busyRef.current) rerunRef.current = true;
    else runRef.current();
  };

  // Leave folder mode; if a live transcript is loaded, regenerate its own
  // notes so the panel doesn't keep showing the stale combined note.
  const clearFolderNotes = () => {
    if (!folderSourceRef.current) return;
    folderSourceRef.current = null;
    setNotesMode("recording");
    if (transcriptRef.current.length > 0 && !busyRef.current) runRef.current();
  };

  return {
    aiNotes,
    isGenerating,
    progress,
    lastUpdated,
    notesProvider,
    error,
    notesMode,
    loadRecordingNotes,
    startFolderNotes,
    clearFolderNotes,
    regenerate: () => {
      if (busyRef.current) {
        rerunRef.current = true;
      } else {
        runRef.current();
      }
    },
  };
}
