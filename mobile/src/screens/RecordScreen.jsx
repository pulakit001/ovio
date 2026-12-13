import { useEffect, useRef, useState } from "react";
import { Mic, Square, Sparkles, Keyboard } from "lucide-react";
import { createDictation, speechSupported } from "../engine/speech";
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
  const [phase, setPhase] = useState("idle"); // idle | listening | saving
  const [lines, setLines] = useState([]);
  const [interim, setInterim] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteBusy, setPasteBusy] = useState(false);

  const sessionRef = useRef(null);
  const linesRef = useRef([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef(null);
  const endRef = useRef(null);
  const stopRequestedRef = useRef(false);

  useEffect(() => () => {
    clearInterval(timerRef.current);
    try {
      sessionRef.current?.stop();
    } catch {}
  }, []);

  // Keep the newest words in view while the user talks.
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

  const start = () => {
    if (!supported || phase !== "idle") return;
    setError("");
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
      onState: (state) => {
        if (state === "stopped" && !stopRequestedRef.current) {
          // The engine gave up (denied microphone, unsupported language).
          clearInterval(timerRef.current);
          setPhase((current) => (current === "listening" ? "idle" : current));
        }
      },
    });

    if (!session) {
      setError("This browser has no on-device speech engine. Use Chrome on Android, or paste text below.");
      return;
    }

    sessionRef.current = session;
    startedAtRef.current = Date.now();
    session.start();
    setPhase("listening");
    timerRef.current = setInterval(() => {
      setElapsed((Date.now() - startedAtRef.current) / 1000);
    }, 500);
  };

  const finish = async () => {
    if (phase !== "listening") return;
    stopRequestedRef.current = true;
    clearInterval(timerRef.current);
    try {
      sessionRef.current?.stop();
    } catch {}
    setInterim("");

    const captured = linesRef.current;
    if (!captured.length) {
      setPhase("idle");
      setError("Nothing was captured. Check that the microphone works, then try again.");
      return;
    }

    setPhase("saving");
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

        <div className="card" style={{ display: "flex", minHeight: 220, maxHeight: "46dvh" }}>
          <div className="transcript">
            {lines.length === 0 && !interim && (
              <div className="tiny">Listening… start talking.</div>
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
            ? "Tap the mic and speak. The phone's speech engine writes the transcript as you talk, then Ovio makes the notes."
            : "This browser cannot listen. Paste a transcript below and Ovio writes the notes."}
        </p>
      </div>

      {!supported && (
        <div className="notice">
          For live speech, open Ovio in Chrome on Android or Safari on iPhone.{" "}
          <button className="btn small ghost" style={{ marginTop: 10 }} onClick={onOpenSettings}>
            Settings
          </button>
        </div>
      )}

      <div className="mic-wrap">
        <button
          className="mic"
          onClick={start}
          disabled={!supported}
          aria-label="Start recording"
        >
          <Mic size={42} strokeWidth={1.7} />
        </button>
        <div className="mic-hint">{supported ? "Tap to start" : "Speech needs a supported browser"}</div>
      </div>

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
            : "No download, no account. The notes are written on your phone from the transcript."}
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
            placeholder="Paste a transcript, or type the meeting notes you took by hand."
          />
          <button className="btn block" onClick={savePasted} disabled={pasteBusy}>
            {pasteBusy ? "Saving…" : "Write notes and save"}
          </button>
        </div>
      )}

      {error && <div className="banner">{error}</div>}

      <div className="tiny" style={{ paddingBottom: 8 }}>
        Ovio Mobile stores recordings in this browser. Nothing is uploaded unless you turn on
        cloud notes.
      </div>
    </div>
  );
}
