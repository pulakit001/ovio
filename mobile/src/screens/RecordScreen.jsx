import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Download, ListChecks, Mic, Square, Sparkles, Keyboard } from "lucide-react";
import { createDictation, isNativeApp, speechSupported } from "../engine/speech";
import {
  downloadSpeechModel,
  getModelStatus,
  modelBridgeAvailable,
} from "../engine/asr";
import { buildNotes, makeTitle, writeNotes } from "../engine/notes";
import { newId, saveRecording } from "../db";
import { clockTime, formatDuration } from "../format";

const MIN_PASTE_CHARS = 20;

export default function RecordScreen({
  lang,
  notesProvider,
  apiKey,
  cloudModel,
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
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteBusy, setPasteBusy] = useState(false);

  const [model, setModel] = useState({
    checked: !native,
    downloaded: !native,
    downloading: false,
    fraction: null,
    label: "",
    name: "speech model",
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

  const refreshModel = useCallback(async () => {
    if (!modelBridgeAvailable()) return;
    const status = await getModelStatus();
    setModel((previous) => ({
      ...previous,
      checked: true,
      downloaded: Boolean(status.downloaded),
      downloading: Boolean(status.downloading),
      name: status.modelName || previous.name,
      label: status.error || previous.label,
    }));
  }, []);

  useEffect(() => {
    refreshModel();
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
    const clean = String(text || "").trim();
    if (!clean) return;
    const next = [...linesRef.current, { t: clockTime(), text: clean }];
    linesRef.current = next;
    setLines(next);
  };

  const startDownload = async () => {
    setError("");
    setModel((previous) => ({ ...previous, downloading: true, fraction: 0, label: "Starting…" }));
    appendLog("Downloading the speech model…");
    try {
      await downloadSpeechModel(({ fraction, label }) => {
        setModel((previous) => ({
          ...previous,
          downloading: true,
          fraction: fraction ?? previous.fraction,
          label: label || previous.label,
        }));
      });
      appendLog("Speech model ready.");
      await refreshModel();
    } catch (downloadError) {
      const message = downloadError?.message || "The download failed.";
      appendLog(`Download failed: ${message}`);
      setError(message);
      setModel((previous) => ({ ...previous, downloading: false }));
    }
  };

  const start = async () => {
    if (phase !== "idle") return;
    if (native && !model.downloaded) {
      setError("Download the speech model first. It is a one-time download.");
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
      setError("This browser cannot listen. Use the text box below.");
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
    try {
      await sessionRef.current?.stop();
    } catch {}
    setInterim("");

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
      });
    } catch (noteError) {
      warning = noteError?.message || "The cloud notes failed, so the phone wrote them instead.";
      notes = writeNotes(transcript);
    }

    const recording = {
      id: newId(),
      title: makeTitle(transcript),
      createdAt: Date.now(),
      durationSec,
      lang,
      lines: captured,
      transcript,
      notes: { ...notes, warning },
    };

    try {
      await saveRecording(recording);
      linesRef.current = [];
      setLines([]);
      setElapsed(0);
      setPhase("idle");
      onSaved?.(recording.id);
    } catch (saveError) {
      setPhase("idle");
      setError(`Could not save this recording: ${saveError?.message || "unknown error"}`);
    }
  };

  const savePasted = async () => {
    const text = pasteText.replace(/\s+/g, " ").trim();
    if (text.length < MIN_PASTE_CHARS) {
      setError("Paste a bit more text first.");
      return;
    }
    setError("");
    setPasteBusy(true);
    let warning = "";
    let notes;
    try {
      notes = await buildNotes({
        transcriptText: text,
        provider: notesProvider,
        apiKey,
        model: cloudModel,
      });
    } catch (noteError) {
      warning = noteError?.message || "The cloud notes failed, so the phone wrote them instead.";
      notes = writeNotes(text);
    }
    const recording = {
      id: newId(),
      title: makeTitle(text),
      createdAt: Date.now(),
      durationSec: 0,
      lang,
      lines: [{ t: clockTime(), text }],
      transcript: text,
      notes: { ...notes, warning },
    };
    try {
      await saveRecording(recording);
      setPasteText("");
      setPasteOpen(false);
      onSaved?.(recording.id);
    } catch (saveError) {
      setError(`Could not save this note: ${saveError?.message || "unknown error"}`);
    } finally {
      setPasteBusy(false);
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
          <div className="tiny">This stays on your phone.</div>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="stack" style={{ gap: 8 }}>
        <div className="eyebrow">New recording</div>
        <h1 className="display">{supported ? "Talk. Ovio writes." : "Notes from text."}</h1>
        <p className="sub">
          {supported
            ? "Tap the mic and speak. A real speech model runs on the phone, writes the transcript, and then Ovio makes the notes."
            : "This browser cannot listen. Paste a transcript below and Ovio writes the notes."}
        </p>
      </div>

      {native && !model.checked && <div className="tiny">Checking the speech model…</div>}

      {native && model.checked && !model.downloaded && (
        <div className="card stack">
          <div className="row between">
            <span className="label">Speech model</span>
            <span className="badge">1 download</span>
          </div>
          <div className="tiny">
            {model.name} runs fully on the phone: accurate English with punctuation, no
            network while recording. Download size is about 670 MB. Keep the app open while it
            downloads.
          </div>
          {model.downloading ? (
            <div className="stack" style={{ gap: 8 }}>
              <div style={{ height: 6, borderRadius: 3, background: "var(--ovio-border)", overflow: "hidden" }}>
                <div
                  style={{
                    height: "100%",
                    width: `${Math.round((model.fraction || 0) * 100)}%`,
                    background: "var(--ovio-accent)",
                    transition: "width 300ms ease",
                  }}
                />
              </div>
              <div className="tiny">
                {model.fraction != null ? `${Math.round(model.fraction * 100)}% · ` : ""}
                {model.label || "Downloading…"}
              </div>
            </div>
          ) : (
            <button className="btn block" onClick={startDownload}>
              <Download size={17} />
              Download speech model
            </button>
          )}
        </div>
      )}

      <div className="mic-wrap">
        <button
          className="mic"
          onClick={start}
          disabled={native && (!model.downloaded || model.downloading)}
          aria-label="Start recording"
        >
          <Mic size={42} strokeWidth={1.7} />
        </button>
        <div className="mic-hint">
          {native && !model.downloaded ? "Download the model first" : supported ? "Tap to start" : "Speech needs a supported browser"}
        </div>
      </div>

      {error && <div className="banner">{error}</div>}

      <div className="card stack" style={{ gap: 12 }}>
        <div className="row">
          <Sparkles size={16} color="var(--ovio-accent)" />
          <span className="label">Notes engine</span>
          <span className="badge" style={{ marginLeft: "auto" }}>
            {notesProvider === "cloud" && apiKey ? "Cloud" : "On-device"}
          </span>
        </div>
        <div className="tiny">
          {notesProvider === "cloud" && apiKey
            ? "A cloud model writes the notes. Only the transcript leaves your phone."
            : "No account. The notes are written on your phone from the transcript."}
        </div>
      </div>

      <button
        className="btn ghost block"
        onClick={() => {
          setPasteOpen((open) => !open);
          setError("");
        }}
      >
        <Keyboard size={17} />
        {pasteOpen ? "Close text input" : "Paste a transcript instead"}
      </button>

      {pasteOpen && (
        <div className="card stack">
          <div className="label">Transcript</div>
          <textarea
            className="textarea"
            value={pasteText}
            onChange={(event) => setPasteText(event.target.value)}
            placeholder="Paste a transcript, or type the notes you took by hand."
          />
          <button className="btn block" onClick={savePasted} disabled={pasteBusy}>
            {pasteBusy ? "Saving…" : "Write notes and save"}
          </button>
        </div>
      )}

      <button className="btn small ghost block" onClick={onOpenSettings}>
        Settings
      </button>

      <div className="tiny" style={{ paddingBottom: 8 }}>
        Recordings stay in this browser. Nothing is uploaded unless you turn on cloud notes.
      </div>
    </div>
  );
}
