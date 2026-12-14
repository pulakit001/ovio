import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Copy,
  RefreshCw,
  Share2,
  Trash2,
} from "lucide-react";
import { buildNotes, writeNotes } from "../engine/notes";
import { deleteRecording, saveRecording } from "../db";
import { formatDate, shortDuration } from "../format";

function notesToText(notes) {
  if (!notes) return "";
  if (notes.raw) return notes.raw;
  if (notes.markdown) return notes.markdown;
  const sections = notes.sections || {};
  const parts = [];
  if (sections.overview) parts.push(`OVERVIEW\n${sections.overview}`);
  const blocks = [
    ["KEY POINTS", sections.keyPoints],
    ["DECISIONS", sections.decisions],
    ["ACTION ITEMS", sections.actions],
    ["OPEN QUESTIONS", sections.followUps],
  ];
  blocks.forEach(([title, list]) => {
    if (list?.length) parts.push(`${title}\n${list.map((item) => `- ${item}`).join("\n")}`);
  });
  return parts.join("\n\n");
}

const BLOCKS = [
  ["Overview", "overview"],
  ["Key points", "keyPoints"],
  ["Decisions", "decisions"],
  ["Action items", "actions"],
  ["Open questions", "followUps"],
];

export default function RecordingSheet({
  recording,
  notesProvider,
  apiKey,
  cloudModel,
  onClose,
  onChanged,
  onDeleted,
}) {
  const [tab, setTab] = useState("notes");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(recording.notes?.warning || "");
  const [notes, setNotes] = useState(recording.notes || null);

  const copyText = useMemo(() => notesToText(notes), [notes]);

  const rewrite = async () => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    let warning = "";
    let next;
    try {
      next = await buildNotes({
        transcriptText: recording.transcript,
        provider: notesProvider,
        apiKey,
        model: cloudModel,
      });
    } catch (error) {
      warning = error?.message || "The cloud notes failed, so the phone wrote them instead.";
      next = writeNotes(recording.transcript);
    }
    const updated = { ...recording, notes: { ...next, warning } };
    await saveRecording(updated);
    setNotes(updated.notes);
    setMessage(warning);
    setBusy(false);
    await onChanged?.();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyText);
      setMessage("Copied to the clipboard.");
    } catch {
      setMessage("Copy is blocked in this browser. Select the text and copy it by hand.");
    }
  };

  const share = async () => {
    if (!navigator.share) {
      await copy();
      return;
    }
    try {
      await navigator.share({ title: recording.title, text: copyText });
    } catch {
      /* the user closed the share sheet */
    }
  };

  const remove = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await deleteRecording(recording.id);
    onDeleted?.();
  };

  const sections = notes?.sections;

  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label={recording.title}>
      <div className="sheet-head">
        <button className="icon-btn" onClick={onClose} aria-label="Back to the library">
          <ArrowLeft size={20} />
        </button>
        <div className="grow">
          <div className="rec-title">{recording.title || "Untitled recording"}</div>
          <div className="rec-meta">
            {formatDate(recording.createdAt)}
            {recording.durationSec > 0 ? ` · ${shortDuration(recording.durationSec)}` : ""}
          </div>
        </div>
        <button className="icon-btn" onClick={share} aria-label="Share">
          <Share2 size={19} />
        </button>
      </div>

      <div className="sheet-body">
        <div className="segmented" role="tablist">
          <button
            className={`seg${tab === "notes" ? " active" : ""}`}
            onClick={() => setTab("notes")}
            role="tab"
            aria-selected={tab === "notes"}
          >
            Notes
          </button>
          <button
            className={`seg${tab === "transcript" ? " active" : ""}`}
            onClick={() => setTab("transcript")}
            role="tab"
            aria-selected={tab === "transcript"}
          >
            Transcript
          </button>
        </div>

        {tab === "notes" ? (
          <div>
            {notes?.markdown ? (
              <div className="markdown">{notes.markdown}</div>
            ) : sections ? (
              BLOCKS.map(([title, key]) => {
                const value = sections[key];
                const empty = Array.isArray(value) ? value.length === 0 : !value;
                if (empty) return null;
                return (
                  <div className="note-block" key={key}>
                    <div className="note-h">{title}</div>
                    {Array.isArray(value) ? (
                      <ul className="note-list">
                        {value.map((item, index) => (
                          <li key={`${key}-${index}`}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <div className="note-p">{value}</div>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="empty">No notes for this recording yet.</div>
            )}

            <div className="row" style={{ marginTop: 24, gap: 8 }}>
              <button className="btn small quiet" onClick={rewrite} disabled={busy}>
                <RefreshCw size={16} />
                {busy ? "Writing…" : "Rewrite notes"}
              </button>
              <button className="btn small ghost" onClick={copy}>
                <Copy size={16} />
                Copy
              </button>
            </div>

            <div className="tiny" style={{ marginTop: 12 }}>
              Written by {
                notes?.engine === "on-device model"
                  ? "the notes model on this phone"
                  : notes?.engine?.startsWith("cloud")
                  ? notes.engine.replace("cloud:", "")
                  : "the on-device engine"
              }.
            </div>
          </div>
        ) : (
          <div className="transcript-text">{recording.transcript}</div>
        )}

        {message && (
          <div className="notice" role="status">
            {message}
          </div>
        )}

        <hr className="hr" />

        <div className="stack">
          <button
            className="btn danger block"
            onClick={remove}
            onBlur={() => setConfirmDelete(false)}
          >
            <Trash2 size={17} />
            {confirmDelete ? "Tap again to delete" : "Delete recording"}
          </button>
          {confirmDelete && <div className="tiny">This cannot be undone.</div>}
        </div>
      </div>
    </div>
  );
}
