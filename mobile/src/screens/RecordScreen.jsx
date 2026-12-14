import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ListChecks, Mic, Square, Sparkles } from "lucide-react";
import { createDictation, isNativeApp, speechSupported } from "../engine/speech";
import {
  DEFAULT_SPEECH_MODEL,
  getSpeechModels,
  modelBridgeAvailable,
  onModelEvent,
  releaseSpeechEngine,
} from "../engine/asr";
import { buildNotes, makeTitle, writeNotes } from "../engine/notes";
import { newId, saveRecording } from "../db";
import { clockTime, formatDuration } from "../format";

export default function RecordScreen({
  lang,
  speechModelId,
  notesProvider,
  apiKey,
  cloudModel,
  notesDepth,
  onSaved,
  onOpenSettings,
}) {
  const supported = speechSupported();
  const native = isNativeApp();

  const [phase, setPhase] = useState("idle"); // idle | starting | listening | saving
  const [lines, setLines] = useState([]);
  const [interim, setInterim] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [log, setLog] = useState([]);
  const [showLog, setShowLog] = useState(false);
  const [stage, setStage] = useState("");

  // English is built in. The Hindi model is a download, so its readiness
  // decides whether the mic can start.
  const [model, setModel] = useState({
    checked: !native,
    downloaded: false,
    name: "speech model",
    hindi: false,
  });

  const sessionRef = useRef(null);
  const linesRef = useRef([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef(null);
  const endRef = useRef(null);
  const stopRequestedRef = useRef(false);
  const genRef = useRef(0);
  const mountedRef = useRef(true);

  const appendLog = useCallback((message) => {
    setLog((previous) => [...previous.slice(-8), message]);
  }, []);

  const selectedModelId = speechModelId || DEFAULT_SPEECH_MODEL;

  const refreshModel = useCallback(async () => {
    if (!modelBridgeAvailable()) return;
    const { models, error: modelError } = await getSpeechModels();
    const selected =
      models.find((item) => item.id === selectedModelId) || models[0] || null;
    setModel((previous) => ({
      ...previous,
      checked: true,
      downloaded: Boolean(selected?.ready),
      name: selected?.name || previous.name,
      hindi: Boolean(selected && !selected.english),
    }));
    if (modelError) appendLog(modelError);
  }, [selectedModelId, appendLog]);

  useEffect(() => {
    refreshModel();
  }, [refreshModel]);

  // A model that becomes ready while this screen is open unlocks the mic.
  useEffect(() => {
    if (!modelBridgeAvailable()) return undefined;
    return onModelEvent((event) => {
      if (event.type === "state" && event.state === "done") refreshModel();
    });
  }, [refreshModel]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      // Unmount invalidates every pending start: a session that lands after
      // this point must stop by itself, or the mic and model stay alive.
      mountedRef.current = false;
      genRef.current += 1;
      clearInterval(timerRef.current);
      try {
        sessionRef.current?.stop();
      } catch {}
      sessionRef.current = null;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [lines, interim]);

  const appendLine = (text) => {
    const cleaned = String(text || "").trim();
    if (!cleaned) return;
    const next = [...linesRef.current, { t: clockTime(), text: cleaned }];
    linesRef.current = next;
    setLines(next);
  };

  const start = async () => {
    if (phase !== "idle") return;
    if (native && !model.downloaded) {
      setError(
        model.hindi
          ? "The Hindi model is not on this phone yet. Open Settings and download it once."
          : "The speech model is missing from this build. Install the app again."
      );
      return;
    }
    const gen = ++genRef.current;
    setError("");
    setLog([]);
    setLines([]);
    linesRef.current = [];
    setInterim("");
    setElapsed(0);
    stopRequestedRef.current = false;

    const session = createDictation({
      lang,
      modelId: selectedModelId,
      onFinal: appendLine,
      onInterim: setInterim,
      onError: (message) => setError(message),
      onLog: appendLog,
      onState: (state) => {
        if (state === "stopped" && !stopRequestedRef.current) {
          clearInterval(timerRef.current);
          setPhase((current) => (current === "listening" || current === "starting" ? "idle" : current));
        }
      },
    });

    if (!session) {
      setError("This browser cannot listen. Open Ovio on your phone to record.");
      return;
    }

    sessionRef.current = session;
    setPhase("starting");
    try {
      await session.start();
    } catch (startError) {
      setPhase("idle");
      setError(startError?.message || "The speech engine did not start.");
      return;
    }

    // The model load can take 15 seconds. If the screen went away or another
    // session replaced this one, shut this session down quietly. Never write
    // state for a session that no longer owns the screen.
    if (!mountedRef.current || gen !== genRef.current) {
      try {
        await session.stop();
      } catch {}
      return;
    }
    if (stopRequestedRef.current) return;
    setPhase((current) => (current === "starting" ? "listening" : current));
    startedAtRef.current = Date.now();
    timerRef.current = setInterval(() => {
      setElapsed((Date.now() - startedAtRef.current) / 1000);
    }, 500);
  };

  const finish = async () => {
    if (phase !== "listening") return;
    stopRequestedRef.current = true;
    clearInterval(timerRef.current);
    setPhase("saving");
    setStage("");
    try {
      await sessionRef.current?.stop();
    } catch {}
    setInterim("");

    // The Hindi model holds about 1.6 GB. Free it before the notes model
    // loads, or a small phone can run out of memory.
    if (native && model.hindi) {
      await releaseSpeechEngine();
    }

    const captured = linesRef.current;
    if (!captured.length) {
      setPhase("idle");
      setError("No words were captured. Open the engine log to see what happened.");
      return;
    }

    const transcript = captured.map((line) => line.text).join(" ");
    const durationSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
    let warning = "";
    let notes;
    try {
      notes = await buildNotes({
        transcriptText: transcript,
        provider: notesProvider,
        apiKey,
        model: cloudModel,
        depth: notesDepth,
        onStage: (name, index) => setStage(index <= 1 ? name : `${name} · agent ${index}`),
      });
    } catch (noteError) {
      warning = noteError?.message || "The cloud notes failed, so the phone wrote them instead.";
      notes = writeNotes(transcript);
    }

    const recording = {
      id: newId(),
      title: notes?.title || makeTitle(transcript),
      createdAt: Date.now(),
      durationSec,
      lang,
      lines: captured,
      transcript,
      notes: { ...notes, warning, transcript },
    };

    try {
      await saveRecording(recording);
      linesRef.current = [];
      setLines([]);
      setElapsed(0);
      setStage("");
      setPhase("idle");
      onSaved?.(recording.id);
    } catch (saveError) {
      setPhase("idle");
      setStage("");
      setError(`Could not save this recording: ${saveError?.message || "unknown error"}`);
    }
  };

  const logCard = (
    <div className="card stack" style={{ gap: 10 }}>
      <button
        className="row between"
        onClick={() => setShowLog((open) => !open)}
        style={{ background: "transparent", border: "none", color: "var(--ovio-text)", cursor: "pointer", width: "100%", minHeight: 44 }}
        aria-expanded={showLog}
      >
        <span className="row" style={{ gap: 8 }}>
          <ListChecks size={16} color="var(--ovio-accent)" />
          <span className="label">Engine log</span>
        </span>
        <ChevronDown
          size={18}
          style={{ transform: showLog ? "rotate(180deg)" : "none", transition: "transform 160ms ease" }}
        />
      </button>
      {showLog && (
        <div className="stack" style={{ gap: 4 }}>
          {(log.length ? log : ["No messages yet."]).map((line, index) => (
            <div key={index} className="tiny">{line}</div>
          ))}
        </div>
      )}
    </div>
  );

  if (phase === "starting") {
    return (
      <div className="screen">
        <div className="card stack" style={{ alignItems: "center", padding: "36px 20px" }}>
          <Sparkles size={22} color="var(--ovio-accent)" />
          <div className="display small" style={{ textAlign: "center" }}>
            Loading the speech model…
          </div>
          <div className="tiny" style={{ textAlign: "center" }}>
            The first load takes a few seconds. Nothing leaves your phone.
          </div>
        </div>
        {logCard}
      </div>
    );
  }

  if (phase === "listening") {
    return (
      <div className="screen">
        <div className="row between">
          <div>
            <div className="row" style={{ gap: 8 }}>
              <span className="live-dot" />
              <span className="eyebrow">Recording</span>
            </div>
            <div className="timer">{formatDuration(elapsed)}</div>
            <div className="tiny" style={{ marginTop: 4 }}>
              {model.hindi
                ? "Hindi speech becomes English text, on this phone."
                : "English speech becomes text, on this phone."}
            </div>
          </div>
          <button className="btn small quiet" onClick={finish}>
            Finish
          </button>
        </div>

        <div className="card" style={{ display: "flex", minHeight: 200, maxHeight: "44dvh" }}>
          <div className="transcript">
            {lines.length === 0 && !interim && (
              <div className="tiny">Listening… speak clearly into the phone.</div>
            )}
            {lines.map((line, index) => (
              <div className="line" key={`${line.t}-${index}`}>
                <span className="line-time">{line.t}</span>
                <span>{line.text}</span>
              </div>
            ))}
            {interim && <div className="interim">{interim}</div>}
            <div ref={endRef} />
          </div>
        </div>

        {error && <div className="banner">{error}</div>}

        <div className="mic-wrap">
          <button className="mic on" onClick={finish} aria-label="Stop and write notes">
            <Square size={30} fill="currentColor" strokeWidth={0} />
          </button>
          <div className="mic-hint">
            {lines.length} {lines.length === 1 ? "line" : "lines"} captured
          </div>
        </div>

        {logCard}
      </div>
    );
  }

  if (phase === "saving") {
    return (
      <div className="screen">
        <div className="card stack" style={{ alignItems: "center", padding: "40px 20px" }}>
          <Sparkles size={22} color="var(--ovio-accent)" />
          <div className="display small" style={{ textAlign: "center" }}>
            Writing your notes…
          </div>
          <div className="tiny" style={{ textAlign: "center" }}>
            {stage ? `${stage} is working.` : "The transcript is ready. The notes team is starting."}
          </div>
          <div className="tiny" style={{ textAlign: "center" }}>
            {notesDepth === "quick" ? "Quick notes" : "Detailed notes"}
            {notesProvider === "cloud"
              ? " · free cloud model, so the transcript goes to OpenRouter."
              : " · on this phone, so nothing leaves it."}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="stack" style={{ gap: 8 }}>
        <div className="eyebrow">New recording</div>
        <h1 className="display">{supported ? "Talk. Ovio writes." : "Speech is not available here."}</h1>
        <p className="sub">
          {supported
            ? "Tap the mic and speak. A real speech model runs on the phone, writes the transcript, and then the notes team makes the notes."
            : "This browser has no speech engine. Open Ovio on your phone to record."}
        </p>
      </div>

      {native && !model.checked && <div className="tiny">Checking the speech model…</div>}

      {native && model.checked && !model.downloaded && (
        <div className="banner">
          {model.hindi
            ? "The Hindi model is not on this phone yet. Open Settings and download it once."
            : "The speech model is missing from this build. Install the app again."}
        </div>
      )}

      {native && model.checked && model.downloaded && (
        <div className="tiny">
          {model.hindi
            ? `${model.name} is ready. Speak Hindi and Ovio writes English.`
            : `${model.name} is ready. English, on the phone.`}
        </div>
      )}

      <div className="mic-wrap">
        <button
          className="mic"
          onClick={start}
          disabled={native && !model.downloaded}
          aria-label="Start recording"
        >
          <Mic size={42} strokeWidth={1.7} />
        </button>
        <div className="mic-hint">
          {native && !model.downloaded
            ? "Model not downloaded"
            : supported
            ? "Tap to start"
            : "Speech needs a supported browser"}
        </div>
      </div>

      {error && <div className="banner">{error}</div>}

      <div className="card stack" style={{ gap: 12 }}>
        <div className="row">
          <Sparkles size={16} color="var(--ovio-accent)" />
          <span className="label">Notes engine</span>
          <span className="badge" style={{ marginLeft: "auto" }}>
            {notesProvider === "cloud" && apiKey ? "Free cloud" : "On-device"}
          </span>
        </div>
        <div className="tiny">
          {notesProvider === "cloud" && apiKey
            ? "The notes team runs on free OpenRouter models. Only the transcript leaves your phone."
            : "No account. The notes team runs on your phone: an analyst, a planner, writers and an editor."}
        </div>
      </div>

      <button className="btn small ghost block" onClick={onOpenSettings}>
        Settings
      </button>

      <div className="tiny" style={{ paddingBottom: 8 }}>
        Recordings stay in this browser. Nothing is uploaded unless you turn on cloud notes.
      </div>
    </div>
  );
}
