import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  IconMic as Mic,
  IconDownload as Download,
  IconCommand as Sparkles,
  IconSend as Send,
  IconClose as X,
  IconNote as PenLine,
  IconDoc as FileText,
  IconTranscript as MessageSquareText,
  IconFolder as Folder,
  IconFolderAdd as FolderPlus,
  IconInbox as Inbox,
  IconChevronRight as ChevronRight,
  IconPlus as Plus,
  IconArrowLeft as ArrowLeft,
  IconSession as Disc,
  IconStop as Square,
  IconNode as Brain,
  IconRefresh as RotateCw,
  IconCopy as Copy,
  IconCheck as Check,
  IconEdit as Pencil,
  IconTrash as Trash2,
  IconStack as Layers,
  IconFolderMove as FolderInput,
  IconClip as Paperclip,
  IconZoomIn as ZoomIn,
  IconZoomOut as ZoomOut,
  IconExpand as Maximize2,
} from "../ui/icons";
import useTranscription from "../hooks/useTranscription";
import useAutoNotes from "../hooks/useAutoNotes";
import { askLibrary, askQuestion } from "../services/ai";
import { useSettings } from "../context/SettingsContext";
import { ANIM_CSS, rowIn, stepIn } from "../ui/anim";
import { COLORS, CTA } from "../ui/theme"; // live theme object — follows dark/light swaps
import {
  fontStack,
  normalizeCustomization,
  recorderLayout,
  timerSizeValue,
  timerWeightValue,
} from "../ui/customization";
import { ModelSetupModal, useLocalModelSetup } from "../ui/ModelSetupModal";
import TransferModal from "../components/TransferModal";
import { ConfirmModal } from "../ui/kit";

const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "InterVar", "Segoe UI Variable Text", "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif';

const PLATFORM = window.electronAPI?.platform ?? "web";

// Example questions shown when the chat is empty. The recording scope stays
// close to the open transcript; the library scope mirrors the Dashboard's
// cross-recording assistant.
const RECORDING_PROMPTS = [
  "Summarize this recording",
  "List the action items",
  "What was decided?",
  "What questions are still open?",
];
const LIBRARY_PROMPTS = [
  "Summarize my latest recording",
  "What are my open action items?",
  "What did I record this week?",
  "What decisions were made recently?",
];

function formatTime(totalSeconds) {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const s = Math.floor(totalSeconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function formatDate(ts) {
  const d = new Date(ts);
  const today = new Date();
  const isToday = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (isToday) return `Today, ${time}`;
  return `${d.toLocaleDateString([], { month: "short", day: "numeric" })}, ${time}`;
}

function genId() {
  return Math.random().toString(36).slice(2, 10);
}

function timeSince(ts) {
  if (!ts) return "";
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 5) return "just now";
  if (diff < 60) return `${diff}s ago`;
  return `${Math.floor(diff / 60)}m ago`;
}

function IconButton({ onClick, children, title, small }) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: small ? 22 : 30,
        height: small ? 22 : 30,
        borderRadius: 6,
        border: "none",
        background: "transparent",
        color: COLORS.textSecondary,
        cursor: "pointer",
        flexShrink: 0,
        transition: "background 120ms ease",
      }}
      onMouseEnter={(e) => (e.currentTarget.style.background = COLORS.surface2)}
      onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
    >
      {children}
    </button>
  );
}

// Inline rename input used for projects, subprojects and recordings.
function InlineRenameRow({ initial, indent, onConfirm, onCancel }) {
  const ref = useRef(null);
  const doneRef = useRef(false);
  const [value, setValue] = useState(initial);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (fn) => {
    if (doneRef.current) return;
    doneRef.current = true;
    fn();
  };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, padding: `3px 10px 3px ${indent}px` }}>
      <input
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Enter") finish(() => onConfirm(value.trim()));
          if (e.key === "Escape") finish(onCancel);
        }}
        onBlur={() => finish(() => { const v = value.trim(); if (v) onConfirm(v); else onCancel(); })}
        style={{ flex: 1, border: `1px solid ${COLORS.borderStrong}`, outline: "none", fontSize: 12.5, fontFamily: FONT, color: COLORS.text, background: COLORS.surface, borderRadius: 6, padding: "4px 8px" }}
      />
    </div>
  );
}

function InlineCreateRow({ placeholder, indent, onConfirm, onCancel }) {
  const ref = useRef(null);
  const [value, setValue] = useState("");
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, padding: `4px 10px 4px ${indent}px` }}>
      <input
        ref={ref}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") { const v = value.trim(); if (v) onConfirm(v); else onCancel(); }
          if (e.key === "Escape") onCancel();
        }}
        onBlur={() => { const v = value.trim(); if (v) onConfirm(v); else onCancel(); }}
        placeholder={placeholder}
        style={{
          flex: 1,
          border: `1px solid ${COLORS.borderStrong}`,
          outline: "none",
          fontSize: 12.5,
          fontFamily: FONT,
          color: COLORS.text,
          background: COLORS.surface,
          borderRadius: 6,
          padding: "4px 7px",
        }}
      />
    </div>
  );
}

// The docked writing surface. Notion's language: no chrome around the text,
// one quiet title line, a full-width page that scrolls, nothing that
// interrupts. It belongs to the open recording and saves as you type.
function NotesSheet({ open, value, onChange, onClose, onInsertTimestamp, elapsed, isRecording, label, textareaRef, bgOverride }) {
  if (!open) return null;
  const trimmed = value.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  return (
    <div style={{
      flexShrink: 0, height: "46%", minHeight: 220, display: "flex", flexDirection: "column",
      background: bgOverride || COLORS.surface, borderTop: `1px solid ${COLORS.border}`,
      animation: "ovioSheetIn 260ms cubic-bezier(.22,1,.36,1) both", overflow: "hidden",
    }}>
      <style>{`@keyframes ovioSheetIn { from { transform: translateY(18px); opacity: 0 } to { transform: translateY(0); opacity: 1 } }`}</style>
      <div style={{ display: "flex", alignItems: "center", gap: 9, rowGap: 6, flexWrap: "wrap", padding: "9px 16px", borderBottom: `1px solid ${COLORS.border}` }}>
        <PenLine size={13} color={COLORS.textSecondary} style={{ flexShrink: 0 }} />
        <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, whiteSpace: "nowrap" }}>Notes</span>
        <span style={{ fontSize: 10.5, color: COLORS.textTertiary, whiteSpace: "nowrap", maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
        {isRecording && (
          <span style={{
            display: "inline-flex", alignItems: "center", gap: 5, flexShrink: 0,
            fontSize: 10.5, fontWeight: 600, color: COLORS.text, background: COLORS.surfaceWell,
            border: `1px solid ${COLORS.borderStrong}`,
            borderRadius: "var(--ovio-radius-chip, 6px)", padding: "2px 7px", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums",
          }}>
            <span style={{ width: 5, height: 5, borderRadius: 1, background: COLORS.red }} /> {formatTime(elapsed)}
          </span>
        )}
        <div style={{ flex: 1, minWidth: 8 }} />
        <span style={{ fontSize: 10.5, color: COLORS.textTertiary, whiteSpace: "nowrap", flexShrink: 0 }}>
          {words} {words === 1 ? "word" : "words"} · saved
        </span>
        <button
          onClick={onInsertTimestamp}
          title="Insert the current timestamp at the cursor"
          style={{
            flexShrink: 0, border: `1px solid ${COLORS.border}`, background: COLORS.surface2, color: COLORS.textSecondary,
            fontFamily: FONT, fontSize: 10.5, fontWeight: 600, borderRadius: "var(--ovio-radius-chip, 6px)", padding: "3px 8px", cursor: "pointer",
          }}
        >
          Timestamp
        </button>
        <IconButton onClick={onClose} title="Close notes" small><X size={13} /></IconButton>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "16px 24px 22px" }}>
        <div style={{ maxWidth: 680, margin: "0 auto", minHeight: "100%", display: "flex" }}>
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape") { e.currentTarget.blur(); onClose(); } }}
            placeholder="Write anything. This page stays with this recording, and the AI notes read it too."
            spellCheck
            style={{
              flex: 1, width: "100%", minHeight: 150, resize: "none", border: "none", outline: "none",
              background: "transparent", color: COLORS.text, fontFamily: FONT, fontSize: 14,
              lineHeight: 1.7, caretColor: COLORS.text, padding: 0,
            }}
          />
        </div>
      </div>
    </div>
  );
}

// Stage metadata for the generation panel: label + which lucide icon pulses.
const GENERATION_STAGES = {
  reading: { label: "Reading transcript", icon: FileText },
  analyzing: { label: "Agents analyzing transcript", icon: Brain },
  combining: { label: "Combining agent findings", icon: Sparkles },
  writing: { label: "Writing detailed notes", icon: PenLine },
  done: { label: "Finishing up", icon: Check },
};

function GeneratingPanel({ progress }) {
  const stage = progress?.stage || "reading";
  const meta = GENERATION_STAGES[stage] || GENERATION_STAGES.reading;
  const StageIcon = meta.icon;
  const total = progress?.totalParts || 0;
  const part = progress?.part || 0;
  // Real percent when known; CSS transition makes every step glide smoothly.
  const percent = typeof progress?.percent === "number"
    ? Math.min(100, Math.max(2, progress.percent))
    : null;

  const detail =
    stage === "analyzing" && total > 1
      ? `Agent ${Math.max(1, part)} of ${total} · part ${Math.max(1, part)}/${total}`
      : stage === "combining" && total > 1
        ? `Merging ${total > REDUCE_HINT ? "in rounds" : `${total} agent summaries`}`
        : stage === "reading"
          ? "Splitting transcript for the agents"
          : meta.label;

  return (
    <div style={{ marginBottom: 14 }}>
      <style>{`
        @keyframes slide {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(350%); }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes genPulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.55; transform: scale(0.92); }
        }
        @keyframes genDots {
          0%, 80%, 100% { opacity: 0.25; }
          40% { opacity: 1; }
        }
        @keyframes genShimmer {
          0% { opacity: 0.35; }
          50% { opacity: 0.7; }
          100% { opacity: 0.35; }
        }
        @keyframes genBarSlide {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(400%); }
        }
        .gen-stage-label { animation: fadeIn 0.35s ease; }
        .ai-notes-content { animation: fadeIn 0.4s ease; }
        .ai-notes-section { animation: fadeIn 0.3s ease; }
      `}</style>

      {/* Thin top progress rail — real percent with smooth transition, or
          an indeterminate slide while percent is unknown. */}
      <div style={{ position: "relative", height: 2, background: COLORS.border, borderRadius: 1, overflow: "hidden" }}>
        {percent != null ? (
          <div
            style={{
              height: "100%",
              width: `${percent}%`,
              background: COLORS.text,
              borderRadius: 1,
              transition: "width 700ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
          />
        ) : (
          <div
            style={{
              position: "absolute", top: 0, left: 0, height: "100%", width: "30%",
              background: COLORS.text, borderRadius: 1,
              animation: "genBarSlide 1.4s ease-in-out infinite",
            }}
          />
        )}
      </div>

      {/* Stage card */}
      <div
        style={{
          marginTop: 10, padding: "12px 14px",
          background: COLORS.surface, border: `1px solid ${COLORS.border}`,
          borderRadius: "var(--ovio-radius-panel, 10px)", textAlign: "left",
        }}
      >
        <div className="gen-stage-label" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span
            style={{
              width: 28, height: 28, borderRadius: "var(--ovio-radius-tile, 8px)", flexShrink: 0,
              background: COLORS.surfaceWell, border: `1px solid ${COLORS.border}`, color: COLORS.text,
              display: "flex", alignItems: "center", justifyContent: "center",
              animation: "genPulse 1.8s ease-in-out infinite",
            }}
          >
            <StageIcon size={15} />
          </span>
          <span style={{ minWidth: 0 }}>
            <span style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: COLORS.text }}>{meta.label}</span>
            </span>
            <span style={{ display: "block", fontSize: 11.5, color: COLORS.textTertiary, marginTop: 2 }}>
              {detail}
              {percent != null && ` · ${Math.round(percent)}%`}
            </span>
          </span>
        </div>

        {/* Content-shaped skeleton preview */}
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 7 }}>
          {[72, 88, 60].map((w, i) => (
            <div
              key={i}
              style={{
                height: 7, width: `${w}%`, borderRadius: 4,
                background: COLORS.border,
                animation: "genShimmer 1.6s ease-in-out infinite",
                animationDelay: `${i * 0.25}s`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// Threshold above which "combining" shows the "in rounds" wording (mirrors
// REDUCE_GROUP in src/services/ai.js).
const REDUCE_HINT = 5;

function AiNotesToolbar({ aiNotes, onRegenerate, isGenerating, providerLabel, regenerateLabel = "Regenerate" }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(aiNotes);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = aiNotes;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handlePDF = () => {
    const w = window.open("", "_blank", "width=800,height=600");
    if (!w) return;
    const html = aiNotes
      .replace(/^## (.+)$/gm, '<h2 style="font-size:18px;font-weight:700;margin:20px 0 8px;color:#182119;border-bottom:1px solid #e4e7e4;padding-bottom:4px;">$1</h2>')
      .replace(/^### (.+)$/gm, '<h3 style="font-size:15px;font-weight:600;margin:16px 0 6px;color:#182119;">$1</h3>')
      .replace(/^- \[ \] (.+)$/gm, '<div style="padding:3px 0;font-size:13px;line-height:1.6;">&#9744; $1</div>')
      .replace(/^- \[x\] (.+)$/gm, '<div style="padding:3px 0;font-size:13px;line-height:1.6;">&#9745; $1</div>')
      .replace(/^- (.+)$/gm, '<div style="padding:2px 0 2px 16px;font-size:13px;line-height:1.6;">&bull; $1</div>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code style="background:#f1f3f1;padding:1px 4px;border-radius:3px;font-size:12px;">$1</code>')
      .replace(/\n\n/g, '<br/><br/>')
      .replace(/\n/g, '<br/>');
    w.document.write(`<!DOCTYPE html><html><head><title>AI Notes</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text",Helvetica,Arial,sans-serif;max-width:700px;margin:40px auto;padding:20px;color:#182119;line-height:1.6;}</style></head><body>${html}</body></html>`);
    w.document.close();
    setTimeout(() => { w.print(); }, 300);
  };

  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
      {providerLabel && (
        <span title="AI provider that generated these notes" style={{
          fontSize: 10, fontWeight: 600, color: COLORS.textTertiary,
          border: `1px solid ${COLORS.border}`, borderRadius: 6,
          padding: "2px 7px", background: COLORS.surface,
          // Never let the row squeeze the label into a 3-line sliver that
          // floats over the notes header.
          flexShrink: 0, whiteSpace: "nowrap", lineHeight: 1.5,
        }}>
          {providerLabel}
        </span>
      )}
      <button
        onClick={handleCopy}
        title="Copy to clipboard"
        style={{
          display: "flex", alignItems: "center", gap: 4,
          border: "none", background: COLORS.surface2, color: COLORS.textSecondary,
          fontSize: 11, fontWeight: 500, borderRadius: 6,
          padding: "5px 10px", cursor: "pointer", fontFamily: FONT,
          transition: "background 120ms ease",
          flexShrink: 0, whiteSpace: "nowrap",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.background = COLORS.surface3)}
        onMouseLeave={(e) => (e.currentTarget.style.background = COLORS.surface2)}
      >
        {copied ? <Check size={11} color={COLORS.text} /> : <Copy size={11} />}
        {copied ? "Copied" : "Copy"}
      </button>
      <button
        onClick={handlePDF}
        title="Download as PDF"
        style={{
          display: "flex", alignItems: "center", gap: 4,
          border: "none", background: COLORS.surface2, color: COLORS.textSecondary,
          fontSize: 11, fontWeight: 500, borderRadius: 6,
          padding: "5px 10px", cursor: "pointer", fontFamily: FONT,
          transition: "background 120ms ease",
          flexShrink: 0, whiteSpace: "nowrap",
        }}
        onMouseEnter={(e) => (e.currentTarget.style.background = COLORS.surface3)}
        onMouseLeave={(e) => (e.currentTarget.style.background = COLORS.surface2)}
      >
        <Download size={11} />
        PDF
      </button>
      <button
        onClick={onRegenerate}
        disabled={isGenerating}
        title="Regenerate notes"
        style={{
          display: "flex", alignItems: "center", gap: 4,
          border: "none", background: isGenerating ? COLORS.surface3 : COLORS.surface2,
          color: COLORS.textSecondary, fontSize: 11, fontWeight: 500,
          borderRadius: 6, padding: "5px 10px", cursor: isGenerating ? "default" : "pointer",
          fontFamily: FONT, transition: "background 120ms ease",
          flexShrink: 0, whiteSpace: "nowrap",
        }}
      >
        <RotateCw size={11} style={{ animation: isGenerating ? "spin 1s linear infinite" : "none" }} />
        {isGenerating ? "Generating…" : regenerateLabel}
      </button>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

// Inline markdown rendering: **bold**, *italic*, `code`
function renderInlineMd(text) {
  const src = text || "";
  const parts = [];
  const regex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last = 0;
  let k = 0;
  let m;
  while ((m = regex.exec(src)) !== null) {
    if (m.index > last) parts.push(src.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("`")) {
      parts.push(
        <code key={`c${k++}`} style={{
          background: COLORS.surface2, padding: "1px 5px", borderRadius: 4, fontSize: 12.5,
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", color: COLORS.text,
        }}>
          {tok.slice(1, -1)}
        </code>
      );
    } else if (tok.startsWith("**")) {
      parts.push(<strong key={`b${k++}`} style={{ fontWeight: 700, color: COLORS.text }}>{tok.slice(2, -2)}</strong>);
    } else {
      parts.push(<em key={`i${k++}`}>{tok.slice(1, -1)}</em>);
    }
    last = m.index + tok.length;
  }
  if (last < src.length) parts.push(src.slice(last));
  return parts;
}

// Parse a markdown pipe-table block (array of raw lines) into { header, rows }
function parseMdTable(tableLines) {
  const rows = tableLines
    .filter((l) => !/^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(l)) // drop the |---|---| separator row
    .map((l) => {
      const trimmed = l.trim().replace(/^\|/, "").replace(/\|$/, "");
      return trimmed.split("|").map((c) => c.trim());
    });
  if (rows.length === 0) return null;
  const [header, ...body] = rows;
  const colCount = header.length;
  const norm = (r) => {
    const c = r.slice(0, colCount);
    while (c.length < colCount) c.push("");
    return c;
  };
  return { header: norm(header), rows: body.map(norm) };
}

const NOTE_TEXT = { fontSize: 13.5, lineHeight: 1.65 };
const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const HR_RE = /^(-{3,}|\*{3,}|_{3,})$/;

function ListMarker({ item }) {
  const box = { height: 22, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 };
  if (item.task) {
    return (
      <span style={{ ...box, width: 16 }}>
        <span style={{
          width: 15, height: 15, borderRadius: 4,
          border: `1.5px solid ${item.checked ? COLORS.text : COLORS.borderStrong}`,
          background: item.checked ? COLORS.text : "transparent",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          {item.checked && <Check size={10} color={COLORS.windowBg} strokeWidth={2.6} />}
        </span>
      </span>
    );
  }
  if (item.ordered) {
    return (
      <span style={{ ...box, justifyContent: "flex-end", minWidth: 18, fontSize: 12.5, fontWeight: 650, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>
        {item.num}.
      </span>
    );
  }
  const level = item.level % 3;
  return (
    <span style={{ ...box, width: 10 }}>
      {level === 0 && <span style={{ width: 5, height: 5, borderRadius: 999, background: COLORS.textSecondary }} />}
      {level === 1 && <span style={{ width: 5, height: 5, borderRadius: 999, border: `1.3px solid ${COLORS.textTertiary}` }} />}
      {level === 2 && <span style={{ width: 6, height: 1.5, borderRadius: 1, background: COLORS.textTertiary }} />}
    </span>
  );
}

function renderAiNotesFormatted(aiNotes) {
  if (!aiNotes) return null;
  const lines = aiNotes.replace(/\r\n/g, "\n").split("\n");
  const elements = [];
  let listItems = [];
  let tableLines = [];
  let quoteLines = [];

  const flushList = () => {
    if (listItems.length === 0) return;
    const items = listItems;
    listItems = [];
    elements.push(
      <div key={`list-${elements.length}`} style={{ display: "flex", flexDirection: "column", gap: 5, margin: "2px 0 14px" }}>
        {items.map((item, i) => (
          <div key={i} style={{
            display: "flex", alignItems: "flex-start", gap: 9, ...NOTE_TEXT,
            paddingLeft: item.level * 22,
            color: item.level > 0 ? COLORS.textSecondary : COLORS.text,
          }}>
            <ListMarker item={item} />
            <span style={{ minWidth: 0, flex: 1 }}>{renderInlineMd(item.text)}</span>
          </div>
        ))}
      </div>
    );
  };

  const flushQuote = () => {
    if (quoteLines.length === 0) return;
    const text = quoteLines.join(" ");
    quoteLines = [];
    const isTldr = /^\*\*(tl;?dr|summary|in short)\b/i.test(text);
    elements.push(
      isTldr ? (
        <div key={`q-${elements.length}`} style={{
          ...NOTE_TEXT, color: COLORS.text, margin: "4px 0 20px", padding: "13px 16px",
          background: COLORS.surfaceWell, border: `1px solid ${COLORS.borderStrong}`,
          borderLeft: `3px solid ${COLORS.text}`, borderRadius: "var(--ovio-radius-panel, 10px)",
        }}>
          {renderInlineMd(text)}
        </div>
      ) : (
        <div key={`q-${elements.length}`} style={{
          ...NOTE_TEXT, color: COLORS.textSecondary, margin: "4px 0 14px", padding: "2px 0 2px 14px",
          borderLeft: `2px solid ${COLORS.borderStrong}`,
        }}>
          {renderInlineMd(text)}
        </div>
      )
    );
  };

  const flushTable = () => {
    if (tableLines.length === 0) return;
    const t = parseMdTable(tableLines);
    tableLines = [];
    if (!t || t.header.length === 0) return;
    elements.push(
      <div key={`table-${elements.length}`} style={{ overflowX: "auto", margin: "6px 0 16px", border: `1px solid ${COLORS.border}`, borderRadius: 12 }}>
        <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5, fontFamily: FONT }}>
          <thead>
            <tr>
              {t.header.map((c, j) => (
                <th key={j} style={{
                  textAlign: "left", padding: "9px 12px", background: COLORS.surface2,
                  borderBottom: `1px solid ${COLORS.borderStrong}`, fontSize: 12,
                  fontWeight: 650, color: COLORS.text, whiteSpace: "nowrap",
                }}>
                  {renderInlineMd(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {t.rows.map((r, ri) => (
              <tr key={ri}>
                {r.map((c, j) => (
                  <td key={j} style={{
                    padding: "9px 12px",
                    borderBottom: ri === t.rows.length - 1 ? "none" : `1px solid ${COLORS.border}`,
                    lineHeight: 1.5, color: j === 0 ? COLORS.text : COLORS.textSecondary, verticalAlign: "top",
                  }}>
                    {renderInlineMd(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  const flushAll = () => {
    flushList();
    flushQuote();
    flushTable();
  };

  const nextNonEmpty = (from) => {
    for (let j = from; j < lines.length; j++) if (lines[j].trim()) return lines[j].trim();
    return "";
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed.startsWith("|")) {
      flushList();
      flushQuote();
      tableLines.push(line);
      continue;
    }
    flushTable();

    if (trimmed.startsWith(">")) {
      flushList();
      quoteLines.push(trimmed.replace(/^>\s?/, ""));
      continue;
    }
    flushQuote();

    if (trimmed === "") {
      // A blank line inside a list keeps the list together when it continues.
      if (listItems.length && LIST_RE.test(lines[i + 1] || "")) continue;
      flushList();
      continue;
    }

    if (HR_RE.test(trimmed)) {
      flushList();
      // Headings already carry their own rule — skip a divider right before one.
      if (!/^#{1,2}\s/.test(nextNonEmpty(i + 1)) && elements.length) {
        elements.push(<div key={i} style={{ height: 1, background: COLORS.border, margin: "18px 0" }} />);
      }
      continue;
    }

    const heading = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flushList();
      const level = heading[1].length;
      const text = renderInlineMd(heading[2].replace(/\s*#+\s*$/, ""));
      const first = elements.length === 0;
      if (level === 1) {
        elements.push(
          <div key={i} className="ai-notes-section" style={{
            fontSize: 22, fontWeight: 750, color: COLORS.text, letterSpacing: "-0.02em",
            lineHeight: 1.25, marginTop: first ? 0 : 24, marginBottom: 12,
          }}>{text}</div>
        );
      } else if (level === 2) {
        elements.push(
          <div key={i} className="ai-notes-section" style={{
            fontSize: 16, fontWeight: 700, color: COLORS.text, letterSpacing: "-0.01em",
            marginTop: first ? 0 : 28, marginBottom: 10, paddingBottom: 8,
            borderBottom: `1px solid ${COLORS.border}`,
          }}>{text}</div>
        );
      } else if (level === 3) {
        elements.push(
          <div key={i} style={{ fontSize: 14.5, fontWeight: 650, color: COLORS.text, marginTop: first ? 0 : 18, marginBottom: 6 }}>{text}</div>
        );
      } else {
        elements.push(
          <div key={i} style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: COLORS.textSecondary, marginTop: 14, marginBottom: 6 }}>{text}</div>
        );
      }
      continue;
    }

    const li = line.match(LIST_RE);
    if (li) {
      const indent = li[1].replace(/\t/g, "  ").length;
      const ordered = /^\d/.test(li[2]);
      const task = !ordered && li[3].match(/^\[([ xX])\]\s+(.*)$/);
      listItems.push({
        level: Math.min(3, Math.floor(indent / 2)),
        ordered,
        num: ordered ? parseInt(li[2], 10) : null,
        task: !!task,
        checked: task ? task[1].toLowerCase() === "x" : false,
        text: task ? task[2] : li[3],
      });
      continue;
    }

    // Indented continuation of the previous list item.
    if (listItems.length && /^\s{2,}\S/.test(line)) {
      listItems[listItems.length - 1].text += ` ${trimmed}`;
      continue;
    }

    flushList();
    elements.push(
      <p key={i} style={{ ...NOTE_TEXT, color: COLORS.text, margin: "0 0 12px" }}>
        {renderInlineMd(trimmed)}
      </p>
    );
  }
  flushAll();
  return elements;
}

// Full-page combined ("folder") notes view: ONE master note synthesized from
// every recording in the subproject — transcripts + existing AI notes fed to
// the multi-agent pipeline. Regenerate re-runs it with the current provider.
function formatBytes(n) {
  if (!n && n !== 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "heic"]);

// One file in the vault strip. Images render their thumbnail from the stored
// copy; everything else gets a quiet extension tile. No tints, no glow — a
// bordered tile like Finder's list view.
function VaultTile({ file, onView, onRemove }) {
  const [thumb, setThumb] = useState(null);
  useEffect(() => {
    let alive = true;
    if (IMAGE_EXTS.has(file.ext)) {
      window.electronAPI?.vaultAPI?.read(file.relPath).then((res) => {
        if (alive && res?.ok) setThumb(`data:${res.mime};base64,${res.data}`);
      }).catch(() => {});
    }
    return () => { alive = false; };
  }, [file.relPath, file.ext]);  return (
    <div
      className="vault-tile"
      onClick={() => onView(file)}
      style={{
        width: 148, flexShrink: 0, cursor: "pointer", position: "relative",
        border: `1px solid ${COLORS.border}`, borderRadius: 10, background: COLORS.surface2,
        overflow: "hidden", transition: "border-color 150ms ease, transform 150ms ease",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = COLORS.borderStrong; e.currentTarget.style.transform = "translateY(-2px)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = COLORS.border; e.currentTarget.style.transform = "translateY(0)"; }}
    >
      <div style={{
        height: 96, display: "flex", alignItems: "center", justifyContent: "center",
        background: COLORS.surface3, overflow: "hidden",
      }}>
        {thumb ? (
          <img src={thumb} alt={file.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <span style={{
            fontSize: 12, fontWeight: 700, letterSpacing: "0.08em",
            color: COLORS.textSecondary, textTransform: "uppercase",
          }}>{file.ext || "file"}</span>
        )}
      </div>
      <div style={{ padding: "7px 9px 8px", background: COLORS.surface }}>
        <div style={{ fontSize: 11.5, fontWeight: 500, color: COLORS.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {file.name}
        </div>
        <div style={{ fontSize: 10, color: COLORS.textTertiary, marginTop: 1, fontVariantNumeric: "tabular-nums" }}>
          {formatBytes(file.size)}
        </div>
      </div>
      <button
        onClick={(e) => { e.stopPropagation(); onRemove(file); }}
        title="Remove"
        style={{
          position: "absolute", top: 5, right: 5, width: 20, height: 20,
          borderRadius: 6, border: "none", cursor: "pointer",
          background: "rgba(10,10,13,0.6)", color: "rgba(255,255,255,0.85)",
          display: "none", alignItems: "center", justifyContent: "center",
        }}
        className="vault-tile-x"
      >
        <X size={11} />
      </button>
    </div>
  );
}

// The vault as a bottom drawer, pinned to the foot of the folder view.
// Hidden (a slim rail) until files exist or the user opens it; expands
// upward to reveal the file strip. One quiet hairline — no glow, no theatre.
function VaultSection({ files, busy, onAdd, onView, onRemove, open, onToggle }) {
  const hasFiles = files.length > 0;
  const expanded = open && hasFiles;
  return (
    <div
      style={{
        flexShrink: 0, marginTop: 10, position: "relative",
        border: `1px solid ${COLORS.border}`, borderRadius: 12,
        background: COLORS.surface, overflow: "hidden",
        transition: "background 200ms ease",
      }}
    >
      {/* Rail — always visible. Everything in one flex row so the label and
          the Add button are always perfectly aligned, collapsed or expanded. */}
      <div
        onClick={() => hasFiles && onToggle()}
        style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "7px 8px 7px 12px",
          cursor: hasFiles ? "pointer" : "default",
          borderBottom: expanded ? `1px solid ${COLORS.border}` : "none",
        }}
      >
        <Paperclip size={12} color={hasFiles ? COLORS.textSecondary : COLORS.textTertiary} />
        <span style={{
          fontSize: 10.5, fontWeight: 700, letterSpacing: "0.09em",
          textTransform: "uppercase", color: COLORS.textTertiary,
        }}>
          Vault{hasFiles ? ` · ${files.length}` : ""}
        </span>
        <div style={{ flex: 1 }} />
        {hasFiles && (
          <ChevronRight size={13} color={COLORS.textTertiary} style={{
            transform: expanded ? "rotate(90deg)" : "rotate(0deg)",
            transition: "transform 220ms cubic-bezier(.16,1,.3,1)",
          }} />
        )}
        <button
          onClick={(e) => { e.stopPropagation(); onAdd(); }}
          disabled={busy}
          title="Attach images, PDFs and documents"
          style={{
            display: "flex", alignItems: "center", gap: 5,
            border: `1px solid ${COLORS.borderStrong}`, borderRadius: 7,
            background: COLORS.surface, color: COLORS.textSecondary,
            fontSize: 11, fontWeight: 500, padding: "4px 9px",
            cursor: busy ? "wait" : "pointer", fontFamily: "inherit",
            transition: "color 150ms ease, border-color 150ms ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.color = COLORS.text; e.currentTarget.style.borderColor = COLORS.borderStrong; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = COLORS.textSecondary; e.currentTarget.style.borderColor = COLORS.borderStrong; }}
        >
          <Paperclip size={11} /> {busy ? "Adding…" : "Add"}
        </button>
      </div>

      {/* Body — expands only when there is something to show */}
      {expanded && (
        <div style={{ padding: "8px 12px 10px" }}>
          <div className="vault-strip" style={{
            display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4,
          }}>
            {files.map((f) => (
              <VaultTile key={f.id} file={f} onView={onView} onRemove={onRemove} />
            ))}
          </div>
        </div>
      )}

      <style>{`
        .vault-strip::-webkit-scrollbar { height: 6px; }
        .vault-strip::-webkit-scrollbar-thumb { background: rgba(130,142,168,0.3); border-radius: 3px; }
        .vault-tile { position: relative; }
        .vault-tile:hover .vault-tile-x { display: flex !important; }
        .vault-tile .vault-tile-x { display: none; }
      `}</style>
    </div>
  );
}

// Fullscreen file viewer — PORTALED to <body>. The old version used
// position:fixed inside the app shell, whose entrance-animation transforms
// trap fixed positioning: the chrome rendered misaligned, the ✕ didn't sit
// under the pointer, and Escape was the only reliable exit. At <body> level
// the overlay covers the entire window (main nav included) and every button
// lands exactly where it looks.
//
// Images: real zoom — wheel, +/- buttons, double-click toggle, drag to pan,
// 0/“Fit” to reset. PDFs/text: inline frames. One uniform dark chrome for
// every type; closes via ✕, Escape, or clicking the empty stage.
function VaultLightbox({ payload, onClose, onRemove }) {
  const { file, url, mime } = payload;
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef(null); // { startX, startY, baseX, baseY }
  const stageRef = useRef(null); // native wheel listener (React's is passive)
  const zoomRef = useRef(1);
  const isImage = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp", "image/svg+xml"].includes(mime);
  const isPdf = mime === "application/pdf";

  const applyZoom = (z) => {
    const next = Math.min(8, Math.max(0.25, z));
    zoomRef.current = next;
    setZoom(next);
    if (next === 1) setOffset({ x: 0, y: 0 });
  };

  // Fresh view per file; wheel-zoom via a native non-passive listener —
  // React's synthetic onWheel is passive, so preventDefault would be ignored
  // and the stage would scroll instead of zooming.
  useEffect(() => { setZoom(1); setOffset({ x: 0, y: 0 }); zoomRef.current = 1; }, [file?.id]);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const handler = (e) => {
      if (!isImage) return;
      e.preventDefault();
      applyZoom(zoomRef.current * Math.pow(1.0015, -e.deltaY));
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, [isImage, url]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); }
      else if (isImage && (e.key === "+" || e.key === "=")) applyZoom(zoom * 1.25);
      else if (isImage && e.key === "-") applyZoom(zoom / 1.25);
      else if (isImage && e.key === "0") { setZoom(1); setOffset({ x: 0, y: 0 }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, zoom, isImage]);

  const onPointerDown = (e) => {
    if (!isImage || zoom === 1) return;
    dragRef.current = { startX: e.clientX, startY: e.clientY, baseX: offset.x, baseY: offset.y };
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    setOffset({ x: d.baseX + (e.clientX - d.startX), y: d.baseY + (e.clientY - d.startY) });
  };
  const onPointerUp = () => { dragRef.current = null; setDragging(false); };

  const chipBtn = {
    width: 30, height: 30, borderRadius: 8, border: `1px solid ${COLORS.borderStrong}`,
    background: "transparent", color: COLORS.text, cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "inherit",
    transition: "background 140ms ease, border-color 140ms ease",
  };

  return createPortal(
    <div
      style={{
        position: "fixed", inset: 0, zIndex: 3000, background: "rgba(5,5,7,0.96)",
        display: "flex", flexDirection: "column",
        animation: "ovioOverlayIn 180ms ease both",
      }}
    >
      {/* Uniform chrome — same language as the app's own titlebars */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          height: 52, minHeight: 52, display: "flex", alignItems: "center",
          justifyContent: "space-between", padding: "0 14px 0 16px", flexShrink: 0,
          borderBottom: `1px solid ${COLORS.border}`, background: COLORS.surface,
        }}
      >
        <span style={{ fontSize: 12.5, color: COLORS.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
          {file.name}
          <span style={{ color: COLORS.textTertiary, marginLeft: 8 }}>{formatBytes(file.size)}</span>
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {isImage && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, marginRight: 6 }}>
              <button onClick={() => applyZoom(zoom / 1.25)} title="Zoom out (−)" style={chipBtn}
                onMouseEnter={(e) => { e.currentTarget.style.background = COLORS.hoverBg; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                <ZoomOut size={14} />
              </button>
              <span style={{
                minWidth: 46, textAlign: "center", fontSize: 11.5, color: COLORS.textSecondary,
                border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "6px 0",
                fontVariantNumeric: "tabular-nums", userSelect: "none",
              }}>{Math.round(zoom * 100)}%</span>
              <button onClick={() => applyZoom(zoom * 1.25)} title="Zoom in (+)" style={chipBtn}
                onMouseEnter={(e) => { e.currentTarget.style.background = COLORS.hoverBg; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                <ZoomIn size={14} />
              </button>
              <button onClick={() => { setZoom(1); setOffset({ x: 0, y: 0 }); }} title="Fit to screen (0)" style={chipBtn}
                onMouseEnter={(e) => { e.currentTarget.style.background = COLORS.hoverBg; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                <Maximize2 size={13} />
              </button>
            </div>
          )}
          <button onClick={() => onRemove(file)} title="Remove file"
            style={{
              display: "flex", alignItems: "center", gap: 5, border: `1px solid ${COLORS.borderStrong}`,
              background: "transparent", color: COLORS.textSecondary, fontSize: 11.5,
              borderRadius: 8, padding: "6px 11px", cursor: "pointer", fontFamily: "inherit",
              transition: "color 140ms ease, border-color 140ms ease",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = COLORS.red; e.currentTarget.style.borderColor = COLORS.red; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = COLORS.textSecondary; e.currentTarget.style.borderColor = COLORS.borderStrong; }}>
            <Trash2 size={12} /> Remove
          </button>
          <button onClick={onClose} title="Close (Esc)"
            style={{
              width: 30, height: 30, borderRadius: 8, border: `1px solid ${COLORS.borderStrong}`,
              background: "transparent", color: COLORS.text, cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
              transition: "background 140ms ease, color 140ms ease, border-color 140ms ease",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,93,93,0.15)"; e.currentTarget.style.color = COLORS.red; e.currentTarget.style.borderColor = COLORS.red; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = COLORS.text; e.currentTarget.style.borderColor = COLORS.borderStrong; }}>
            <X size={14} />
          </button>
        </div>
      </div>

      {/* Stage — clicking empty space closes; content never does */}
      <div
        ref={stageRef}
        onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        style={{
          flex: 1, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center",
          padding: "20px 24px 24px", overflow: "hidden", position: "relative",
          cursor: isImage && zoom > 1 ? (dragging ? "grabbing" : "grab") : "default",
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        {url && isPdf ? (
          <iframe src={url} title={file.name} style={{ width: "100%", height: "100%", border: "none", borderRadius: 8, background: "#fff" }} />
        ) : url && (mime === "text/plain" || mime === "text/csv") ? (
          <iframe src={url} title={file.name} style={{ width: "100%", height: "100%", border: "none", borderRadius: 8, background: COLORS.surface }} />
        ) : url ? (
          <img
            src={url}
            alt={file.name}
            draggable={false}
            onDoubleClick={() => applyZoom(zoom === 1 ? 2 : 1)}
            style={{
              maxWidth: zoom === 1 ? "100%" : "none",
              maxHeight: zoom === 1 ? "100%" : "none",
              width: zoom === 1 ? "auto" : `${zoom * 100}%`,
              transform: `translate(${offset.x}px, ${offset.y}px)`,
              transformOrigin: "center center",
              objectFit: "contain", borderRadius: 4, userSelect: "none",
            }}
          />
        ) : (
          <span style={{ fontSize: 12, color: COLORS.textTertiary }}>Loading…</span>
        )}
      </div>
    </div>,
    document.body
  );
}

function FolderNotesView({
  projectName,
  subName,
  sources,
  notes,
  isGenerating,
  progress,
  error,
  lastUpdated,
  provider,
  onClose,
  onRegenerate,
}) {
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", background: COLORS.windowBg, animation: "ovioViewIn 380ms cubic-bezier(.22,1,.36,1) both" }}>
      {/* Header */}
      <div style={{
        height: 48, minHeight: 48, display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "0 20px", borderBottom: `1px solid ${COLORS.border}`, background: COLORS.surface, flexShrink: 0,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <Layers size={16} color={COLORS.textSecondary} style={{ flexShrink: 0 }} />
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0 }}>
            <span style={{ fontSize: 13.5, fontWeight: 600, color: COLORS.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              Combined Notes
            </span>
            <span style={{ fontSize: 12, color: COLORS.textTertiary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {projectName ? `${projectName} / ${subName}` : ""}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {lastUpdated && !isGenerating && (
            <span style={{ fontSize: 11, color: COLORS.textTertiary }}>Updated {timeSince(lastUpdated)}</span>
          )}
          {notes && !isGenerating && (
            <AiNotesToolbar
              aiNotes={notes}
              onRegenerate={onRegenerate}
              isGenerating={isGenerating}
              providerLabel={provider}
              regenerateLabel="Regenerate combined notes"
            />
          )}
        </div>
      </div>

      {/* Source references: rectangular tags, no pill capsules */}
      <div style={{
        display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap",
        padding: "9px 20px", borderBottom: `1px solid ${COLORS.border}`, background: COLORS.sidebarBg, flexShrink: 0,
      }}>
        <span style={{ fontSize: 11, fontWeight: 600, color: COLORS.textTertiary, marginRight: 4 }}>
          {sources.length} source{sources.length === 1 ? "" : "s"}
        </span>
        {sources.map((s, i) => (
          <span key={i} title={s.label} style={{
            ...rowIn(i, 40),
            display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 550, color: COLORS.textSecondary,
            background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: 7, padding: "3px 8px", maxWidth: 210,
            transition: "border-color 140ms ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.borderColor = COLORS.borderStrong; }}
          onMouseLeave={(e) => { e.currentTarget.style.borderColor = COLORS.border; }}
          >
            <Disc size={10} style={{ flexShrink: 0 }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.label}</span>
          </span>
        ))}
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: "auto", padding: "20px 28px" }}>
        <div style={{ maxWidth: 780, margin: "0 auto" }}>
          {isGenerating && <GeneratingPanel progress={progress} />}

          {error && (
            <div style={{ padding: 12, background: "rgba(255,93,93,0.12)", borderRadius: 9, color: COLORS.red, fontSize: 12, marginBottom: 12 }}>
              {error}
            </div>
          )}

          {notes && !isGenerating && (
            <div className="ai-notes-content">{renderAiNotesFormatted(notes)}</div>
          )}

          {isGenerating && !notes && !error && (
            <div style={{ padding: "24px 0", textAlign: "center", color: COLORS.textTertiary, fontSize: 13 }}>
              Synthesizing {sources.length} recording{sources.length === 1 ? "" : "s"}…
            </div>
          )}
        </div>
      </div>

      {/* Footer: back + regenerate */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "10px 20px", borderTop: `1px solid ${COLORS.border}`, background: COLORS.surface, flexShrink: 0,
      }}>
        <button onClick={onClose} style={{
          display: "flex", alignItems: "center", gap: 6, border: `1px solid ${COLORS.borderStrong}`,
          background: COLORS.surface, color: COLORS.text, fontSize: 12.5, fontWeight: 550,
          borderRadius: 9, padding: "7px 14px", cursor: "pointer",
        }}>
          <ArrowLeft size={13} /> Back to recordings
        </button>
        <button onClick={onRegenerate} disabled={isGenerating} style={{
          display: "flex", alignItems: "center", gap: 6, border: "none", background: CTA.bg, color: CTA.fg,
          fontSize: 12.5, fontWeight: 600, borderRadius: 9, padding: "7px 14px",
          cursor: isGenerating ? "default" : "pointer", opacity: isGenerating ? 0.5 : 1,
        }}>
          <RotateCw size={12} /> {isGenerating ? "Generating…" : "Regenerate"}
        </button>
      </div>
    </div>
  );
}

export default function MacNoteTaker({
  projects,
  setProjects,
  recordingsBySub,
  setRecordingsBySub,
  navProjectId,
  navSubprojectId,
  navRecordingId,
  clearNavRecording,
  onNavigateToDashboard,
  onRecordingStatus,
  ambientSignal,
  onAmbientStatus,
  vaultBySub,
  setVaultBySub,
}) {
  const { settings, getActiveOpenRouterKeys, hasAnyKey } = useSettings();

  // Customize → Record screen: the ten stage arrangements and the six
  // per-element colour overrides. Empty colour means "follow the theme".
  const customize = normalizeCustomization(settings?.customization);
  const recCfg = customize.recorder;
  const stageLayout = recorderLayout(recCfg.layout);
  const stageColors = recCfg.colors || {};
  const tint = (key, fallback) => stageColors[key] || fallback;
  const sidebarVisible = stageLayout.sidebar !== "none";
  const panelVisible = stageLayout.panel !== "hidden";
  const timerFontSize = timerSizeValue(recCfg.timerSize);
  const timerFontWeight = timerWeightValue(recCfg.timerWeight);
  const panelWidth = recCfg.panelWidth || 400;
  const stageFramed = recCfg.stageFrame !== "open";

  // Local-model gate: while Parakeet is still installing or downloading, record
  // must NOT start a session before Parakeet is ready
  // and paint a red error at the bottom. It opens a progress popup instead.
  const localModelSetup = useLocalModelSetup();
  const [modelWaitOpen, setModelWaitOpen] = useState(false);
  // Gate on ANY local checkpoint, not just Parakeet: switching to Nemotron
  // must show the same "model still downloading" popup instead of starting a
  // session that the sidecar cannot serve yet.
  const localModelBlocked =
    localModelSetup.available &&
    (settings?.mode || "local") !== "cloud" &&
    ["parakeet", "qwen3", "nemotron"].includes(settings?.localSttModel) &&
    !localModelSetup.ready;
  const [expanded, setExpanded] = useState({});
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [selectedSubprojectId, setSelectedSubprojectId] = useState(null);
  const [activeRecordingId, setActiveRecordingId] = useState(null);

  const [creatingProject, setCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [creatingSubFor, setCreatingSubFor] = useState(null);
  const [confirmState, setConfirmState] = useState(null); // { title, message, onConfirm }

  // ---- Vault: files attached to the current subfolder ----
  // Metadata (vaultBySub) is OWNED by App (shared with the ⌘K palette) and
  // passed in; binaries live in userData/files/<subId>/... (main process).
  // Only one gallery/lightbox is open at a time.
  const [vaultLightbox, setVaultLightbox] = useState(null); // { file, url, mime } | null
  const [vaultBusy, setVaultBusy] = useState(false);
  // The vault drawer at the bottom of the folder view: hidden (collapsed)
  // until files are added or the user opens it.
  const [vaultOpen, setVaultOpen] = useState(false);
  const currentVaultFiles = vaultBySub?.[selectedSubprojectId] || [];

  const [label, setLabel] = useState("Untitled Recording");
  const [elapsed, setElapsed] = useState(0);
  const [notes, setNotes] = useState([]);
  // The docked notes sheet: free-form writing that belongs to this recording.
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [tab, setTab] = useState("transcript");
  const [bars, setBars] = useState(Array.from({ length: 40 }, () => 4));
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [aiMessages, setAiMessages] = useState([]);
  const [aiLoading, setAiLoading] = useState(false);
  // The chat can answer from the open recording or from the entire library.
  // Both entry points share the same input; this only changes the scope.
  const [askScope, setAskScope] = useState("recording");
  const [editingLabel, setEditingLabel] = useState(false);
  const [renamingItem, setRenamingItem] = useState(null); // { kind: "project"|"subproject"|"recording", pid, sid, id }
  const [hoveredId, setHoveredId] = useState(null);
  const [autoScroll, setAutoScroll] = useState(true);
  // Ambient recording (global-shortcut popup): everything lands in this
  // fixed "General Folder" so the user never has to pick a folder mid-work.
  const GENERAL_PROJECT_ID = "general-folder-project";
  const GENERAL_SUB_ID = "general-folder-sub";

  // Flattened library for library-wide questions: every recording in every
  // project/folder, tagged with where it lives so answers can cite sources.
  const allRecordings = useMemo(() => {
    const out = [];
    for (const project of projects || []) {
      for (const sub of project.subprojects || []) {
        for (const rec of recordingsBySub?.[sub.id] || []) {
          out.push({
            ...rec,
            sid: sub.id,
            pid: project.id,
            project: project.name,
            folder: sub.name,
          });
        }
      }
    }
    return out;
  }, [projects, recordingsBySub]);

  // Move-to-folder for recordings: picker target, row flying out, sidebar
  // flash on the destination and the confirmation toast.
  const [movePickFor, setMovePickFor] = useState(null);
  const [flyingOutId, setFlyingOutId] = useState(null);
  const [flashSid, setFlashSid] = useState(null);
  const [moveToast, setMoveToast] = useState(null);
  // Sliding indicator under the active right-sidebar tab.
  const tabBarRef = useRef(null);
  const tabRefs = useRef({});
  const [tabGlow, setTabGlow] = useState({ left: 0, width: 0 });

  const elapsedRef = useRef(0);
  const transcriptContainerRef = useRef(null);
  const transcriptEndRef = useRef(null);
  const aiEndRef = useRef(null);
  const noteInputRef = useRef(null);
  const labelInputRef = useRef(null);
  const notesUpdatedRef = useRef(null);
  // True while we're inside a recording that was opened from the Dashboard,
  // so the top-left back button can return there instead of the list.
  const cameFromDashboardRef = useRef(false);

  const {
    transcript,
    setTranscript,
    interim,
    isTranscribing,
    activeEngine,
    enginePending,
    error: speechError,
    start: startTranscription,
    stop: stopTranscription,
    clearInterim,
  } = useTranscription();

  const {
    aiNotes,
    isGenerating: notesGenerating,
    progress: notesProgress,
    lastUpdated: notesLastUpdated,
    notesProvider,
    error: notesError,
    regenerate: regenerateNotes,
    loadRecordingNotes,
    startFolderNotes,
    clearFolderNotes,
  } = useAutoNotes(transcript, isTranscribing, noteDraft);

  const [isRecording, setIsRecording] = useState(false);

  // Live label of the STT engine actually producing the transcript right now.
  const engineLabel = activeEngine
    ? {
        parakeet: "Local · Parakeet-TDT v3 (streaming)",
        qwen3: "Local · Qwen3-ASR (streaming)",
        nemotron: "Local · Nemotron 3.5 ASR (streaming)",
      }[settings?.localSttModel] || "Local · streaming"
    : "";
  // The first Parakeet load after launch takes ~a minute. Saying "Listening…"
  // with an empty panel made it look broken; name what is actually happening.
  const listeningLabel = enginePending
    ? "Loading the local model — this first start takes up to a minute…"
    : `Listening…${engineLabel ? ` — ${engineLabel}` : ""}`;

  useEffect(() => {
    if (!navProjectId) return;
    cameFromDashboardRef.current = true;
    setSelectedProjectId(navProjectId);
    setExpanded((prev) => ({ ...prev, [navProjectId]: true }));
    if (navSubprojectId) {
      setSelectedSubprojectId(navSubprojectId);
      return;
    }
    // Project-level jump from a Dashboard card: open the drawer and land on
    // the folder with the freshest recording so the stage shows real content.
    const project = projects.find((p) => p.id === navProjectId);
    if (project && !(project.subprojects || []).length) {
      // Older projects (or ones created without a folder) have no subfolder
      // yet, so there was nowhere to put recordings. Give them one now.
      const sid = genId();
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, subprojects: [{ id: sid, name: p.name || "General" }] } : p))
      );
      setExpanded((prev) => ({ ...prev, [project.id]: true }));
      setSelectedSubprojectId(sid);
      return;
    }
    const latestSub = (project?.subprojects || [])
      .map((sub) => ({
        id: sub.id,
        at: (recordingsBySub[sub.id] || []).reduce((max, rec) => Math.max(max, rec.createdAt || 0), 0),
      }))
      .sort((a, b) => b.at - a.at)[0];
    setSelectedSubprojectId(latestSub?.id ?? null);
    // Only re-run when the requested destination changes; recordings/projects
    // updates must not yank the user back to another folder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navProjectId, navSubprojectId]);

  // Auto-open the folder with the newest recording when the Recorder is opened
  // with no destination. Layouts that hide the folder list (Console, Focus,
  // Split, Cinema) otherwise land on an empty "Choose a recording folder" card
  // even when the library has recordings.
  useEffect(() => {
    if (selectedSubprojectId || activeRecordingId || navProjectId || creatingProject) return;
    const candidates = [];
    for (const project of projects || []) {
      for (const sub of project.subprojects || []) {
        const recs = recordingsBySub?.[sub.id] || [];
        const latest = recs.reduce((max, rec) => Math.max(max, rec.createdAt || 0), 0);
        candidates.push({ pid: project.id, sid: sub.id, latest, count: recs.length });
      }
    }
    if (candidates.length === 0) return;
    candidates.sort((a, b) => (b.latest - a.latest) || (b.count - a.count));
    const pick = candidates[0];
    if (pick?.sid) selectSubproject(pick.pid, pick.sid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, recordingsBySub, selectedSubprojectId, activeRecordingId, navProjectId, creatingProject]);

  useEffect(() => {
    if (navRecordingId && selectedSubprojectId) {
      const recs = recordingsBySub[selectedSubprojectId] || [];
      const rec = recs.find((r) => r.id === navRecordingId);
      if (rec) {
        openRecording(rec, true);
      }
      clearNavRecording?.();
    }
  }, [navRecordingId, selectedSubprojectId, recordingsBySub]);

  useEffect(() => { elapsedRef.current = elapsed; }, [elapsed]);

  // Report recording status up to the shell so it can show the
  // background recording pill when the user navigates away.
  useEffect(() => {
    onRecordingStatus?.({
      isRecording,
      label,
      startedAtMs: Date.now() - elapsedRef.current * 1000,
    });
  }, [isRecording, label, onRecordingStatus]);

  // Continuous feed for the floating ambient popup (recording / paused / off +
  // running label + seconds) so its tiny UI always matches the session.
  useEffect(() => {
    const panelState = isRecording ? "recording" : activeRecordingId ? "paused" : "off";
    onAmbientStatus?.({ panelState, label, elapsed });
  }, [isRecording, activeRecordingId, label, elapsed, onAmbientStatus]);

  useEffect(() => { if (editingLabel) labelInputRef.current?.select(); }, [editingLabel]);

  useEffect(() => {
    if (!isRecording) return;
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    const id = setInterval(() => {
      setBars((prev) => prev.map(() => (isRecording ? 6 + Math.random() * 34 : 4)));
    }, 260);
    return () => clearInterval(id);
  }, [isRecording]);

  useEffect(() => {
    if (autoScroll) {
      transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [transcript, interim, tab, autoScroll]);

  useEffect(() => { aiEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [aiMessages, aiLoading]);

  useEffect(() => { if (noteOpen) noteInputRef.current?.focus(); }, [noteOpen]);

  useEffect(() => {
    if (notesLastUpdated) {
      notesUpdatedRef.current = setInterval(() => setNotesUpdateTick((t) => t + 1), 10000);
    }
    return () => { if (notesUpdatedRef.current) clearInterval(notesUpdatedRef.current); };
  }, [notesLastUpdated]);

  const [, setNotesUpdateTick] = useState(0);

  const handleTranscriptScroll = useCallback(() => {
    const el = transcriptContainerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
    setAutoScroll(atBottom);
  }, []);

  useEffect(() => {
    if (!activeRecordingId || !selectedSubprojectId) return;
    setRecordingsBySub((prev) => {
      const list = prev[selectedSubprojectId] || [];
      const idx = list.findIndex((r) => r.id === activeRecordingId);
      if (idx === -1) return prev;
      const updated = {
        ...list[idx],
        label,
        duration: elapsed,
        transcript,
        notes,
        notesDraft: noteDraft,
        aiMessages,
        aiNotes,
        // Which model wrote these notes, and when — so reopening a recording
        // can put the right label and timestamp back on its notes.
        aiNotesProvider: notesProvider || list[idx].aiNotesProvider,
        aiNotesUpdatedAt: notesLastUpdated || list[idx].aiNotesUpdatedAt,
      };
      const nextList = [...list];
      nextList[idx] = updated;
      return { ...prev, [selectedSubprojectId]: nextList };
    });
  }, [label, elapsed, transcript, notes, noteDraft, aiMessages, aiNotes, notesProvider, notesLastUpdated, activeRecordingId, selectedSubprojectId]);

  // Measure the active tab button so the small indicator line can slide under it.
  useEffect(() => {
    const el = tabRefs.current[tab];
    const wrap = tabBarRef.current;
    if (el && wrap) {
      const wr = wrap.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      setTabGlow({ left: er.left - wr.left, width: er.width });
    }
  }, [tab]);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      setIsRecording(false);
      stopTranscription();
    } else {
      if (localModelBlocked) {
        setModelWaitOpen(true);
        return;
      }
      setIsRecording(true);
      setAutoScroll(true);
      startTranscription();
    }
  }, [isRecording, localModelBlocked, startTranscription, stopTranscription]);

  // The "please wait" popup must get out of the way on its own. It used to
  // stay over the recorder after the install finished, so the user could start
  // talking while a card they had already answered sat on top of the page.
  // The moment the model is usable, close it and start the session they asked
  // for with the first record press.
  useEffect(() => {
    if (!modelWaitOpen || !localModelSetup.ready) return;
    setModelWaitOpen(false);
    if (!isRecording) {
      setIsRecording(true);
      setAutoScroll(true);
      startTranscription();
    }
  }, [modelWaitOpen, localModelSetup.ready, isRecording, startTranscription]);

  const stopRecording = useCallback(() => {
    setIsRecording(false);
    stopTranscription();
    setTab("ai-notes");
  }, [stopTranscription]);

  // ---- Ambient recording (global-shortcut popup) ---------------------------
  // Every popup session is stored in the fixed "General Folder" so the user
  // never has to pick a folder mid-work; they can move it afterwards.
  const ensureGeneralFolder = useCallback(() => {
    // The inbox is pinned FIRST in the list, has exactly one (hidden)
    // subfolder as its storage bucket, and can never be renamed, deleted,
    // or given more subfolders. Existing installs are migrated in place:
    // any recordings in stray General subfolders are folded into the bucket.
    setProjects((prev) => {
      const existing = prev.find((p) => p.id === GENERAL_PROJECT_ID);
      if (existing) {
        if (existing.subprojects.length === 1 && existing.subprojects[0].id === GENERAL_SUB_ID && prev[0]?.id === GENERAL_PROJECT_ID) {
          return prev;
        }
        return [
          { ...existing, name: "General Folder", subprojects: [{ id: GENERAL_SUB_ID, name: "General Folder" }] },
          ...prev.filter((p) => p.id !== GENERAL_PROJECT_ID),
        ];
      }
      return [
        {
          id: GENERAL_PROJECT_ID,
          name: "General Folder",
          subprojects: [{ id: GENERAL_SUB_ID, name: "General Folder" }],
        },
        ...prev,
      ];
    });
    setRecordingsBySub((prev) =>
      prev[GENERAL_SUB_ID] ? prev : { ...prev, [GENERAL_SUB_ID]: [] }
    );
  }, [GENERAL_PROJECT_ID, GENERAL_SUB_ID]);

  // The inbox must exist from the moment the recorder mounts — not just
  // when the first ambient recording starts — so it's always visible/pinnable.
  useEffect(() => {
    ensureGeneralFolder();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startAmbientRecording = useCallback(() => {
    // The shortcut can fire while the model is still installing — the floating
    // panel has no room for the explanation, so the main window shows it.
    if (localModelBlocked) {
      setModelWaitOpen(true);
      return;
    }
    ensureGeneralFolder();
    if (activeRecordingId) {
      const isAmbientSession = (recordingsBySub[GENERAL_SUB_ID] || []).some((r) => r.id === activeRecordingId);
      if (isAmbientSession) {
        if (!lastAmbientDoneRef.current && isRecording) {
        // The current ambient session is LIVE (recording): keep it going —
        // the fresh popup simply reflects it. A live mic capture is never
        // clobbered by another press; the popup mirrors this session.
        return;
        }
        // Finished or paused session still open for review — fold it away and
        // start a BRAND-NEW recording. Every shortcut press = a new capture;
        // nothing silently resumes an old one.
        lastAmbientDoneRef.current = false;
        setActiveRecordingId(null);
        try { stopTranscription(); } catch {}
      } else {
        // A NORMAL (non-ambient) session is open. If it's actively recording,
        // the popup reflects the live recording; if it's just being viewed we
        // start a fresh ambient recording instead of resuming the old one.
        if (isRecording) return;
      }
    }
    cameFromDashboardRef.current = false;
    const rec = {
      id: genId(),
      label: "Ambient Recording",
      createdAt: Date.now(),
      duration: 0,
      transcript: [],
      notes: [],
      notesDraft: "",
      aiMessages: [],
      aiNotes: "",
      ambient: true,
    };
    setSelectedProjectId(GENERAL_PROJECT_ID);
    setSelectedSubprojectId(GENERAL_SUB_ID);
    setRecordingsBySub((prev) => ({
      ...prev,
      [GENERAL_SUB_ID]: [rec, ...(prev[GENERAL_SUB_ID] || [])],
    }));
    setLabel("Ambient Recording");
    setElapsed(0);
    setTranscript([]);
    setNotes([]);
    setNoteDraft("");
    setAiMessages([]);
    loadRecordingNotes(null);
    clearInterim();
    setTab("transcript");
    setAiOpen(false);
    setActiveRecordingId(rec.id);
    setAutoScroll(true);
    setIsRecording(true);
    startTranscription();
  }, [
    activeRecordingId, isRecording, recordingsBySub, toggleRecording,
    ensureGeneralFolder, clearInterim, startTranscription, loadRecordingNotes,
    localModelBlocked,
    GENERAL_PROJECT_ID, GENERAL_SUB_ID,
  ]);

  // Set once an ambient session has been "done" (saved) but the review view is
  // still open — the next shortcut press should start a new recording.
  const lastAmbientDoneRef = useRef(false);

  const finishAmbientRecording = useCallback(() => {
    if (!activeRecordingId) return;
    const isAmbientSession = (recordingsBySub[GENERAL_SUB_ID] || []).some((r) => r.id === activeRecordingId);
    setIsRecording(false);
    try { stopTranscription(); } catch {}
    // Only ambient popup sessions get the "Ambient · …" timestamp rename; a
    // live normal session is simply stopped exactly like the in-app Stop.
    if (!isAmbientSession) return;
    lastAmbientDoneRef.current = true;
    const stamp = new Date();
    const day = stamp.toLocaleDateString([], { month: "short", day: "numeric" });
    const time = stamp.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    setLabel(`Ambient · ${day}, ${time}`);
  }, [activeRecordingId, recordingsBySub, GENERAL_SUB_ID, stopTranscription]);

  const cancelAmbientRecording = useCallback(() => {
    const id = activeRecordingId;
    const wasInGeneral = selectedSubprojectId === GENERAL_SUB_ID;
    // Discard only ambient sessions we created via the popup — a normal
    // recording session is never thrown away by "cancel".
    const rec = wasInGeneral ? (recordingsBySub[GENERAL_SUB_ID] || []).find((r) => r.id === id) : null;
    if (rec?.ambient) {
      setRecordingsBySub((prev) => ({
        ...prev,
        [GENERAL_SUB_ID]: (prev[GENERAL_SUB_ID] || []).filter((r) => r.id !== id),
      }));
    }
    setIsRecording(false);
    setActiveRecordingId(null);
    try { stopTranscription(); } catch {}
  }, [activeRecordingId, selectedSubprojectId, recordingsBySub, GENERAL_SUB_ID, stopTranscription]);

  // React to commands coming from the floating ambient popup.
  useEffect(() => {
    const cmd = ambientSignal?.cmd;
    if (!cmd) return;
    if (cmd === "record") startAmbientRecording();
    else if (cmd === "pause") { if (isRecording) toggleRecording(); }
    else if (cmd === "resume") { if (activeRecordingId && !isRecording) toggleRecording(); }
    else if (cmd === "done") finishAmbientRecording();
    else if (cmd === "cancel") cancelAmbientRecording();
    else if (cmd?.cmd === "open") {
      // Popup clicked (wave/clock zone): reveal the session where it lives —
      // General Folder — so the app lands on exactly that recording.
      if (activeRecordingId) {
        setSelectedProjectId(GENERAL_PROJECT_ID);
        setSelectedSubprojectId(GENERAL_SUB_ID);
      }
    } else if (cmd?.cmd === "rename") {
      // Live rename from the popup's title field — update the open session's
      // label and its stored record.
      const name = String(cmd.name || "").trim();
      if (!name || !activeRecordingId) return;
      setLabel(name);
      setRecordingsBySub((prev) => ({
        ...prev,
        [GENERAL_SUB_ID]: (prev[GENERAL_SUB_ID] || []).map((r) =>
          r.id === activeRecordingId ? { ...r, label: name } : r
        ),
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambientSignal]);

  // ---- Vault: add / remove / view files for the current subfolder --------
  const addFiles = async () => {
    if (!selectedSubprojectId || vaultBusy) return;
    setVaultBusy(true);
    try {
      const res = await window.electronAPI?.vaultAPI?.pick(selectedSubprojectId);
      if (res?.ok && res.added?.length) {
        setVaultBySub((prev) => ({
          ...prev,
          [selectedSubprojectId]: [...(prev[selectedSubprojectId] || []), ...res.added],
        }));
        // New files land: reveal the drawer so the user sees them immediately.
        setVaultOpen(true);
      }
    } finally {
      setVaultBusy(false);
    }
  };
  const removeFile = async (file) => {
    if (!selectedSubprojectId) return;
    try { await window.electronAPI?.vaultAPI?.remove(file.relPath); } catch {}
    setVaultBySub((prev) => ({
      ...prev,
      [selectedSubprojectId]: (prev[selectedSubprojectId] || []).filter((f) => f.id !== file.id),
    }));
    setVaultLightbox((lb) => (lb?.file?.id === file.id ? null : lb));
  };
  // Open a file in the fullscreen viewer. Images/PDFs load via vault:read
  // (base64 data URL); other types open with the native default app.
  const viewFile = async (file) => {
    if (vaultLightbox?.file?.id === file.id) return;
    if (["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "pdf", "txt", "md", "csv"].includes(file.ext)) {
      setVaultLightbox({ file, url: null, mime: null });
      try {
        const res = await window.electronAPI?.vaultAPI?.read(file.relPath);
        if (res?.ok) {
          setVaultLightbox({ file, url: `data:${res.mime};base64,${res.data}`, mime: res.mime });
        } else {
          setVaultLightbox(null);
        }
      } catch {
        setVaultLightbox(null);
      }
    } else {
      window.electronAPI?.vaultAPI?.open(file.relPath);
    }
  };

  // ---- Move a recording to another folder --------------------------------
  const beginMove = (recId) => {
    if (renamingItem) setRenamingItem(null);
    setMovePickFor((cur) => (cur === recId ? null : recId));
  };

  // Transfer targets: General Folder (when moving elsewhere) + every project
  // subfolder except the recording's current one.
  const moveTargets = useMemo(() => {
    const list = [];
    if (selectedSubprojectId !== GENERAL_SUB_ID) {
      list.push({ sid: GENERAL_SUB_ID, sname: "General Folder", pname: "Inbox", name: "General Folder", isGeneral: true });
    }
    projects.forEach((p) => {
      if (p.id === GENERAL_PROJECT_ID) return;
      p.subprojects.forEach((s) => {
        if (s.id === selectedSubprojectId) return;
        list.push({ sid: s.id, sname: s.name, pname: p.name, name: s.name });
      });
    });
    return list;
  }, [projects, selectedSubprojectId, GENERAL_PROJECT_ID, GENERAL_SUB_ID]);

  const moveCurrentLabel = useMemo(() => {
    if (selectedSubprojectId === GENERAL_SUB_ID) return "General Folder";
    const proj = projects.find((p) => p.subprojects.some((s) => s.id === selectedSubprojectId));
    const sub = proj?.subprojects.find((s) => s.id === selectedSubprojectId);
    return proj && sub ? `${proj.name} / ${sub.name}` : "current folder";
  }, [projects, selectedSubprojectId, GENERAL_SUB_ID]);

  const pickMoveTarget = (recId, toSid, toName) => {
    const fromSid = selectedSubprojectId;
    setMovePickFor(null);
    if (!recId || !fromSid || toSid === fromSid) return;
    const has = (recordingsBySub[fromSid] || []).some((r) => r.id === recId);
    if (!has) return;
    // Fly the row out, then commit the move and flash the destination.
    setFlyingOutId(recId);
    setTimeout(() => {
      setRecordingsBySub((prev) => {
        const from = prev[fromSid] || [];
        const moved = from.find((r) => r.id === recId);
        if (!moved) return prev;
        return {
          ...prev,
          [fromSid]: from.filter((r) => r.id !== recId),
          [toSid]: [moved, ...(prev[toSid] || [])],
        };
      });
      setFlyingOutId(null);
      setFlashSid(toSid);
      setMoveToast(toName);
      const targetProject = projects.find((p) => p.subprojects.some((s) => s.id === toSid));
      if (targetProject) setExpanded((prev) => ({ ...prev, [targetProject.id]: true }));
    }, 300);
  };

  useEffect(() => {
    if (!flashSid) return;
    const t = setTimeout(() => setFlashSid(null), 1500);
    return () => clearTimeout(t);
  }, [flashSid]);

  useEffect(() => {
    if (!moveToast) return;
    const t = setTimeout(() => setMoveToast(null), 2800);
    return () => clearTimeout(t);
  }, [moveToast]);

  useEffect(() => {
    const fatal = speechError && (
      speechError.includes("denied") || speechError.includes("Denied") ||
      speechError.includes("failed") || speechError.includes("lost") ||
      speechError.includes("key") || speechError.includes("error")
    );
    if (fatal && isRecording) {
      setIsRecording(false);
      stopTranscription();
    }
  }, [speechError, isRecording, stopTranscription]);

  // The sheet is free-form now, so the old one-line popover only drops a
  // timestamp where the caret is — the writing itself is never reshaped.
  const insertTimestamp = () => {
    const stamp = `[${formatTime(elapsed)}] `;
    const el = noteInputRef.current;
    setNoteDraft((text) => {
      if (!el) return `${text}${text && !text.endsWith("\n") ? "\n" : ""}${stamp}`;
      const start = el.selectionStart ?? text.length;
      const end = el.selectionEnd ?? start;
      const next = text.slice(0, start) + stamp + text.slice(end);
      requestAnimationFrame(() => {
        try { el.focus(); const pos = start + stamp.length; el.setSelectionRange(pos, pos); } catch {}
      });
      return next;
    });
  };

  const handleDownload = () => {
    const transcriptBody = transcript.length === 0 ? "(none)" : transcript.map((l) => `[${l.time}] ${l.text}`).join("\n");
    const notesBody = notes.length === 0 ? "(none)" : notes.map((n) => `[${n.time}] ${n.text}`).join("\n");
    const aiNotesBody = aiNotes || "(none)";
    const draftBody = noteDraft.trim() || "(none)";
    const body = `${label}\n\nTRANSCRIPT\n\n${transcriptBody}\n\nNOTES\n\n${notesBody}\n\nFREE NOTES\n\n${draftBody}\n\nAI NOTES\n\n${aiNotesBody}`;
    const blob = new Blob([body], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${label.replace(/[^\w\- ]/g, "").trim() || "recording"}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleAskAI = useCallback(async (raw) => {
    const question = (typeof raw === "string" ? raw : aiInput).trim();
    if (!question || aiLoading) return;
    setAiInput("");
    setAiOpen(true);
    const nextMessages = [...aiMessages, { role: "user", content: question }];
    setAiMessages(nextMessages);
    setAiLoading(true);
    try {
      // Always read the freshest API keys straight from the main process —
      // the React-context copy can be stale if keys were added or changed
      // during this session, which made the chat silently fail while the
      // auto-summary (which re-reads keys every run) kept working.
      let keys = {
        openrouterKeys: getActiveOpenRouterKeys(),
        aiProvider: settings?.aiProvider || "cloud",
        localLlmModel: settings?.localLlmModel || "qwen3-8b",
      };
      try {
        const plain = await window.settingsAPI?.getPlain?.();
        if (plain) {
          keys = {
            openrouterKeys: plain.openrouterKeys?.length ? plain.openrouterKeys : keys.openrouterKeys,
            aiProvider: plain.aiProvider || keys.aiProvider,
            localLlmModel: plain.localLlmModel || keys.localLlmModel,
          };
        }
      } catch {}
      // Send the recent conversation so follow-up questions keep their context.
      const history = aiMessages.slice(-8);
      let text;
      let sources = [];
      if (askScope === "library") {
        // Same retrieval + citation engine the Dashboard uses — the answer
        // spans every recording in the library, not just the open one.
        const res = await askLibrary(keys, question, allRecordings);
        text = res.text;
        sources = res.sources || [];
      } else {
        text = await askQuestion(keys, transcript, aiNotes, question, history);
      }
      setAiMessages((prev) => [...prev, {
        role: "assistant",
        content: text || "(The assistant returned an empty response.)",
        sources,
        scope: askScope,
      }]);
    } catch (err) {
      console.error("[ovio] AI chat failed:", err);
      const msg = (err && err.message) || "Something went wrong reaching the assistant.";
      setAiMessages((prev) => [...prev, { role: "assistant", content: `⚠️ ${msg}` }]);
    } finally {
      setAiLoading(false);
    }
  }, [aiInput, aiLoading, aiMessages, transcript, aiNotes, settings, getActiveOpenRouterKeys, askScope, allRecordings]);

  const addProject = (name) => {
    const clean = String(name || "").trim();
    if (!clean) { setCreatingProject(false); setNewProjectName(""); return; }
    const id = genId();
    const subId = genId();
    // A new project gets one folder right away and opens it, so recording can
    // start at once instead of leaving the user on an empty placeholder.
    setProjects((prev) => [...prev, { id, name: clean, subprojects: [{ id: subId, name: clean }] }]);
    setExpanded((prev) => ({ ...prev, [id]: true }));
    setCreatingProject(false);
    setNewProjectName("");
    selectSubproject(id, subId);
  };

  const addSubprojectLocal = (projectId, name) => {
    // The inbox has no subfolders — creation inside General is a no-op.
    if (projectId === GENERAL_PROJECT_ID) return;
    const id = genId();
    setProjects((prev) =>
      prev.map((p) =>
        p.id === projectId ? { ...p, subprojects: [...p.subprojects, { id, name }] } : p
      )
    );
    setExpanded((prev) => ({ ...prev, [projectId]: true }));
    setCreatingSubFor(null);
    selectSubproject(projectId, id);
  };

  const selectSubproject = (projectId, subprojectId) => {
    cameFromDashboardRef.current = false;
    setActiveRecordingId(null);
    setIsRecording(false);
    try { stopTranscription(); } catch {}
    setSelectedProjectId(projectId);
    setSelectedSubprojectId(subprojectId);
    // Leave any combined-notes view behind when switching folders.
    setFolderNotesOpen(false);
    setFolderSources([]);
    clearFolderNotes();
  };

  // ---- Rename & delete (projects, subprojects, recordings) ----
  const startRename = (item) => {
    // General Folder is identity, not a label — rename is blocked.
    if (item.kind === "project" && item.id === GENERAL_PROJECT_ID) return;
    if (item.kind === "subproject" && (item.id === GENERAL_SUB_ID || item.pid === GENERAL_PROJECT_ID)) return;
    setRenamingItem(item);
  };

  const commitRename = (name) => {
    const item = renamingItem;
    setRenamingItem(null);
    const clean = (name || "").trim();
    if (!item || !clean) return;
    if (item.kind === "project") {
      setProjects((prev) => prev.map((p) => (p.id === item.id ? { ...p, name: clean } : p)));
    } else if (item.kind === "subproject") {
      setProjects((prev) =>
        prev.map((p) =>
          p.id !== item.pid
            ? p
            : { ...p, subprojects: p.subprojects.map((s) => (s.id === item.id ? { ...s, name: clean } : s)) }
        )
      );
    } else if (item.kind === "recording") {
      setRecordingsBySub((prev) => ({
        ...prev,
        [item.sid]: (prev[item.sid] || []).map((r) => (r.id === item.id ? { ...r, label: clean } : r)),
      }));
    }
  };

  const clearSelectionIfRemoved = (sid) => {
    if (selectedSubprojectId === sid) {
      setActiveRecordingId(null);
      setIsRecording(false);
      stopTranscription();
      setSelectedSubprojectId(null);
    }
  };

  const removeProject = (pid) => {
    // General Folder is the inbox — it cannot be deleted.
    if (pid === GENERAL_PROJECT_ID) return;
    const proj = projects.find((p) => p.id === pid);
    const subIds = (proj?.subprojects || []).map((s) => s.id);
    setConfirmState({
      title: `Delete "${proj?.name || "project"}"?`,
      message: "This will permanently delete the project along with all its folders and recordings.",
      onConfirm: () => {
        setConfirmState(null);
        setProjects((prev) => prev.filter((p) => p.id !== pid));
        setRecordingsBySub((prev) => {
          const next = { ...prev };
          subIds.forEach((id) => delete next[id]);
          return next;
        });
        subIds.forEach((id) => clearSelectionIfRemoved(id));
      },
    });
  };

  const removeSubproject = (pid, sid) => {
    // The inbox subfolder is the General Folder itself — not removable.
    if (pid === GENERAL_PROJECT_ID || sid === GENERAL_SUB_ID) return;
    const sub = projects.find((p) => p.id === pid)?.subprojects.find((s) => s.id === sid);
    setConfirmState({
      title: `Delete "${sub?.name || "folder"}"?`,
      message: "All recordings inside this folder will be permanently removed.",
      onConfirm: () => {
        setConfirmState(null);
        setProjects((prev) =>
          prev.map((p) => (p.id !== pid ? p : { ...p, subprojects: p.subprojects.filter((s) => s.id !== sid) }))
        );
        setRecordingsBySub((prev) => {
          const next = { ...prev };
          delete next[sid];
          return next;
        });
        clearSelectionIfRemoved(sid);
      },
    });
  };

  const removeRecording = (sid, rid) => {
    const rec = (recordingsBySub[sid] || []).find((r) => r.id === rid);
    setConfirmState({
      title: `Delete "${rec?.label || "this recording"}"?`,
      message: "Its transcript, notes, and AI summary will be permanently removed.",
      onConfirm: () => {
        setConfirmState(null);
        setRecordingsBySub((prev) => ({ ...prev, [sid]: (prev[sid] || []).filter((r) => r.id !== rid) }));
        if (activeRecordingId === rid) {
          setActiveRecordingId(null);
          stopTranscription();
        }
      },
    });
  };

  const openRecording = (rec, fromDashboard = false) => {
    // Never leak a running session into a different recording.
    cameFromDashboardRef.current = fromDashboard;
    if (isRecording) stopRecording();
    setLabel(rec.label);
    setElapsed(rec.duration || 0);
    setTranscript(rec.transcript || []);
    setNotes(rec.notes || []);
    setNoteDraft(rec.notesDraft || "");
    setNoteOpen(false);
    setAiMessages(rec.aiMessages || []);
    // Notes belong to the recording, never to the view: a new or different
    // recording must not inherit the last one's summary or model chip.
    loadRecordingNotes(rec);
    clearInterim();
    setTab("transcript");
    setAiOpen(false);
    setIsRecording(false);
    setActiveRecordingId(rec.id);
    setAutoScroll(true);
  };

  // Jump to a recording cited by a library-wide answer.
  const openSource = (src) => {
    const project = (projects || []).find((p) =>
      (p.subprojects || []).some((s) => s.id === src?.sid)
    );
    const rec = (recordingsBySub?.[src?.sid] || []).find((r) => r.id === src?.id);
    if (!project || !rec) return;
    selectSubproject(project.id, src.sid);
    openRecording(rec, false);
  };

  const createRecording = () => {
    if (!selectedSubprojectId) return;
    cameFromDashboardRef.current = false;
    const id = genId();
    const rec = {
      id, label: "Untitled Recording", createdAt: Date.now(),
      duration: 0, transcript: [], notes: [], notesDraft: "", aiMessages: [], aiNotes: "",
    };
    setRecordingsBySub((prev) => ({
      ...prev,
      [selectedSubprojectId]: [...(prev[selectedSubprojectId] || []), rec],
    }));
    openRecording(rec);
  };

  const exitRecordingSession = () => {
    // Order matters: flip the UI state first so the view change can never be
    // blocked by a failure inside transcription teardown.
    setIsRecording(false);
    setActiveRecordingId(null);
    try { stopTranscription(); } catch {}
  };

  const backToList = () => {
    const fromDashboard = cameFromDashboardRef.current;
    cameFromDashboardRef.current = false;
    clearNavRecording?.();
    exitRecordingSession();
    // If we entered this recording from the Dashboard, "back" returns there.
    if (fromDashboard && onNavigateToDashboard) onNavigateToDashboard();
  };

  // Breadcrumb navigation: jump straight to a project or a subproject from
  // the recording header, stopping any active session first.
  const goToProject = (pid) => {
    cameFromDashboardRef.current = false;
    clearNavRecording?.();
    exitRecordingSession();
    setSelectedProjectId(pid);
    setSelectedSubprojectId(null);
    setExpanded((prev) => ({ ...prev, [pid]: true }));
  };

  const goToSubproject = (pid, sid) => {
    cameFromDashboardRef.current = false;
    clearNavRecording?.();
    selectSubproject(pid, sid);
  };

  const currentProject = projects.find((p) => p.id === selectedProjectId);
  const currentSubproject = currentProject?.subprojects.find((s) => s.id === selectedSubprojectId);
  const currentRecordings = (recordingsBySub[selectedSubprojectId] || [])
    .slice().sort((a, b) => b.createdAt - a.createdAt);

  // Ovio's downloaded local models need no API key.
  const usesLocalAi = settings?.aiProvider === "localOnly";
  const noApiKey = !hasAnyKey() && !usesLocalAi;

  // ---- Combined ("folder") notes: ONE master note from every recording ----
  // Eligible = has a transcript or AI notes worth feeding to the model.
  const [folderNotesOpen, setFolderNotesOpen] = useState(false);
  const [folderSources, setFolderSources] = useState([]);
  const eligibleRecordings = currentRecordings.filter(
    (r) => (r.transcript?.length || 0) > 0 || (r.aiNotes || "").trim()
  );
  const enterFolderNotes = () => {
    if (eligibleRecordings.length === 0) return;
    cameFromDashboardRef.current = false;
    clearNavRecording?.();
    exitRecordingSession();
    const sources = eligibleRecordings.map((r) => ({
      label: r.label,
      createdAt: r.createdAt,
      transcript: r.transcript || [],
      notes: r.notes || [],
      aiNotes: r.aiNotes || "",
    }));
    setFolderSources(sources);
    setFolderNotesOpen(true);
    startFolderNotes(
      sources,
      `${currentProject?.name || "Project"} / ${currentSubproject?.name || "Folder"}`
    );
  };
  const exitFolderNotes = () => {
    setFolderNotesOpen(false);
    setFolderSources([]);
    clearFolderNotes();
  };

  return (
    <div
      className="ovio-font-record"
      style={{
        flex: 1, display: "flex", flexDirection: "column", overflow: "hidden",
        "--ovio-font-record": fontStack(customize.fonts.recorder),
        fontFamily: fontStack(customize.fonts.recorder),
      }}
    >
      <style>{ANIM_CSS}</style>
      {/* Top bar */}
      <div className="ov-rec-top" style={{
        height: 48, minHeight: 48, display: "flex", alignItems: "center",
        padding: "0 18px",
        borderBottom: `1px solid ${COLORS.border}`, background: COLORS.surface,
        gap: 10,
        animation: "ovioFadeDown 300ms cubic-bezier(.22,1,.36,1) both",
      }}>
        {activeRecordingId ? (
          <>
            <IconButton onClick={backToList} title="Back to recordings"><ArrowLeft size={16} /></IconButton>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: COLORS.textSecondary, minWidth: 0 }}>
              {currentProject ? (
                <button
                  onClick={(e) => { e.stopPropagation(); goToProject(currentProject.id); }}
                  title={`Go to project "${currentProject.name}"`}
                  style={{
                    whiteSpace: "nowrap", flexShrink: 0,
                    border: "none", background: "transparent", padding: 0, margin: 0,
                    font: "inherit", fontSize: 13, color: COLORS.textSecondary, cursor: "pointer",
                    transition: "color 120ms ease",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = COLORS.text)}
                  onMouseLeave={(e) => (e.currentTarget.style.color = COLORS.textSecondary)}
                >
                  {currentProject.name}
                </button>
              ) : (
                <span style={{ whiteSpace: "nowrap" }}>…</span>
              )}
              <ChevronRight size={12} style={{ flexShrink: 0 }} />
              {currentSubproject ? (
                <button
                  onClick={(e) => { e.stopPropagation(); goToSubproject(currentProject.id, currentSubproject.id); }}
                  title={`Go to recordings in "${currentSubproject.name}"`}
                  style={{
                    whiteSpace: "nowrap", flexShrink: 0,
                    border: "none", background: "transparent", padding: 0, margin: 0,
                    font: "inherit", fontSize: 13, color: COLORS.textSecondary, cursor: "pointer",
                    transition: "color 120ms ease",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = COLORS.text)}
                  onMouseLeave={(e) => (e.currentTarget.style.color = COLORS.textSecondary)}
                >
                  {currentSubproject.name}
                </button>
              ) : (
                <span style={{ whiteSpace: "nowrap" }}>…</span>
              )}
              <ChevronRight size={12} style={{ flexShrink: 0 }} />
              {editingLabel ? (
                <input
                  ref={labelInputRef} value={label} onChange={(e) => setLabel(e.target.value)}
                  onBlur={() => setEditingLabel(false)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === "Escape") setEditingLabel(false); }}
                  style={{ fontSize: 13, fontWeight: 620, color: COLORS.text, border: "none", outline: "none", background: "transparent", fontFamily: FONT, padding: 0, minWidth: 140 }}
                />
              ) : (
                <span onClick={() => setEditingLabel(true)} title="Click to rename"
                  style={{ fontSize: 13, fontWeight: 620, color: COLORS.text, cursor: "text", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {label}
                </span>
              )}
            </div>
            <div style={{ flex: 1 }} />
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 10px", borderRadius: 7, background: COLORS.surfaceWell, border: `1px solid ${COLORS.border}` }}>
              <span style={{ width: 7, height: 7, borderRadius: 2, background: isRecording ? COLORS.red : COLORS.textTertiary }} />
              <span style={{ fontSize: 12.5, fontWeight: 600, color: COLORS.text, fontVariantNumeric: "tabular-nums" }}>{formatTime(elapsed)}</span>
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 13.5, fontWeight: 620, color: COLORS.text, letterSpacing: "-0.01em" }}>
              {currentProject && currentSubproject
                ? (currentProject.name === currentSubproject.name ? currentProject.name : `${currentProject.name} / ${currentSubproject.name}`)
                : "Recorder Studio"}
            </div>
            {!sidebarVisible && (
              <select
                value={selectedSubprojectId || ""}
                onChange={(e) => {
                  const [pid, sid] = String(e.target.value || "").split("::");
                  if (pid && sid) selectSubproject(pid, sid);
                }}
                title="Switch folder"
                aria-label="Switch folder"
                style={{
                  height: 30, maxWidth: 280, padding: "0 8px",
                  border: `1px solid ${COLORS.border}`, borderRadius: 7,
                  background: COLORS.surfaceWell, color: COLORS.text,
                  fontSize: 12, fontFamily: "inherit", outline: "none", cursor: "pointer",
                }}
              >
                {!selectedSubprojectId && <option value="">Switch folder…</option>}
                {(projects || []).flatMap((p) => (p.subprojects || []).map((s) => (
                  <option key={s.id} value={`${p.id}::${s.id}`}>
                    {p.id === GENERAL_PROJECT_ID ? "General Folder" : (p.name === s.name ? p.name : `${p.name} / ${s.name}`)}
                  </option>
                )))}
              </select>
            )}
            <div style={{ flex: 1 }} />
          </>
        )}
      </div>

      {/* Body */}
      <div style={{ flex: 1, display: "flex", minHeight: 0 }}>
        {/* Sidebar — Finder-style source list */}
        <div data-tour="recorder-sidebar" className="ov-rec-side" style={{
          width: 240, minWidth: 240, flexDirection: "column",
          display: sidebarVisible ? "flex" : "none",
          order: stageLayout.sidebar === "right" ? 3 : 0,
          borderRight: stageLayout.sidebar === "right" ? "none" : `1px solid ${COLORS.border}`,
          borderLeft: stageLayout.sidebar === "right" ? `1px solid ${COLORS.border}` : "none",
          background: tint("sidebar", COLORS.sidebarBg),
        }}>
          <div className="ov-rec-tree" style={{ flex: 1, overflowY: "auto", padding: "10px 8px" }}>
            {/* ===== General Folder — the pinned inbox. Distinct design:
                no expand chevron, no subprojects, no rename/delete; a glowing
                inbox chip + live count. Everything recorded from the popup
                or the quick-start lands here. ===== */}
            {(() => {
              const gen = projects.find((p) => p.id === GENERAL_PROJECT_ID);
              if (!gen) return null;
              const count = (recordingsBySub[GENERAL_SUB_ID] || []).length;
              const isSel = selectedProjectId === GENERAL_PROJECT_ID;
              return (
                <div
                  onClick={() => selectSubproject(GENERAL_PROJECT_ID, GENERAL_SUB_ID)}
                  style={{
                    display: "flex", alignItems: "center", gap: 9, marginBottom: 10,
                    padding: "10px 11px", cursor: "pointer",
                    borderRadius: 12,
                    border: `1px solid ${isSel ? COLORS.borderStrong : COLORS.border}`,
                    background: isSel ? COLORS.selected : COLORS.surface,
                    boxShadow: "none",
                    transition: "border-color 200ms ease, background 200ms ease, box-shadow 220ms ease",
                  }}
                  onMouseEnter={(e) => { if (!isSel) e.currentTarget.style.borderColor = COLORS.borderStrong; }}
                  onMouseLeave={(e) => { if (!isSel) e.currentTarget.style.borderColor = COLORS.border; }}
                >
                  <div style={{
                    width: 30, height: 30, borderRadius: "var(--ovio-radius-tile, 8px)", flexShrink: 0,
                    background: COLORS.surfaceWell, border: `1px solid ${COLORS.border}`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <Inbox size={15} color={COLORS.textSecondary} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 700, color: COLORS.text, letterSpacing: -0.1 }}>General Folder</div>
                    <div style={{ fontSize: 10.5, color: COLORS.textTertiary }}>{count} recording{count === 1 ? "" : "s"}</div>
                  </div>
                  {count > 0 && (
                    <span style={{
                      fontSize: 11, fontWeight: 650, fontVariantNumeric: "tabular-nums",
                      color: COLORS.textSecondary, flexShrink: 0,
                    }}>{count}</span>
                  )}
                </div>
              );
            })()}

            {/* Section header */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "2px 6px 6px" }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: COLORS.textTertiary, letterSpacing: 0.2 }}>Projects</span>
              <IconButton onClick={() => setCreatingProject(true)} title="New project" small><FolderPlus size={13} /></IconButton>
            </div>

            {projects.filter((p) => p.id !== GENERAL_PROJECT_ID).length === 0 && !creatingProject ? (
              <div style={{ fontSize: 12, color: COLORS.textTertiary, padding: "8px 6px", lineHeight: 1.6 }}>
                No projects yet.<br />Create one to organize your recordings.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                {projects.filter((p) => p.id !== GENERAL_PROJECT_ID).map((p) => (
                  <div key={p.id}>
                    {/* Project (folder) row */}
                    {renamingItem?.kind === "project" && renamingItem.id === p.id ? (
                      <div style={{ padding: "2px 0" }}>
                        <InlineRenameRow initial={p.name} indent={8} onConfirm={commitRename} onCancel={() => setRenamingItem(null)} />
                      </div>
                    ) : (
                    <div
                      onClick={() => setExpanded((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                      title={p.name}
                      style={{
                        display: "flex", alignItems: "center", gap: 6,
                        padding: "5px 8px", cursor: "pointer", borderRadius: 6,
                        height: 26,
                        transition: "background 150ms ease, transform 120ms ease",
                      }}
                      onMouseEnter={(e) => { setHoveredId(p.id); if (!expanded[p.id]) { e.currentTarget.style.background = COLORS.surface3; e.currentTarget.style.transform = "translateX(2px)"; } }}
                      onMouseLeave={(e) => { setHoveredId(null); if (!expanded[p.id]) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.transform = "translateX(0)"; } }}
                    >
                      <ChevronRight size={13} color={COLORS.textTertiary} style={{ transition: "transform 150ms ease", transform: expanded[p.id] ? "rotate(90deg)" : "rotate(0deg)" }} />
                      <Folder size={15} color={COLORS.textSecondary} strokeWidth={1.8} style={{ fill: "none" }} />
                      <span style={{ fontSize: 13, color: COLORS.text, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 500 }}>{p.name}</span>
                      {hoveredId === p.id && (
                        <IconButton onClick={(e) => { e.stopPropagation(); startRename({ kind: "project", id: p.id }); }} title="Rename project" small><Pencil size={11} /></IconButton>
                      )}
                      {hoveredId === p.id && (
                        <IconButton onClick={(e) => { e.stopPropagation(); removeProject(p.id); }} title="Delete project" small><Trash2 size={11} /></IconButton>
                      )}
                      <IconButton onClick={(e) => { e.stopPropagation(); setExpanded((prev) => ({ ...prev, [p.id]: true })); setCreatingSubFor(p.id); }} title="New subproject" small><Plus size={12} /></IconButton>
                    </div>
                    )}

                    {/* Subprojects — the drawer glides open with a height +
                        opacity transition instead of popping in */}
                    <div style={{
                      overflow: "hidden",
                      maxHeight: expanded[p.id] ? `${(p.subprojects.length + (creatingSubFor === p.id ? 1 : 0)) * 25 + 8}px` : 0,
                      opacity: expanded[p.id] ? 1 : 0,
                      marginTop: expanded[p.id] ? 1 : 0,
                      transition: "max-height 260ms cubic-bezier(.22,1,.36,1), opacity 200ms ease, margin-top 260ms cubic-bezier(.22,1,.36,1)",
                    }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
                          {p.subprojects.map((s) => (
                            renamingItem?.kind === "subproject" && renamingItem.id === s.id ? (
                              <div key={s.id} style={{ marginLeft: 16, padding: "2px 0" }} onClick={(e) => e.stopPropagation()}>
                                <InlineRenameRow initial={s.name} indent={8} onConfirm={commitRename} onCancel={() => setRenamingItem(null)} />
                              </div>
                            ) : (
                              <div
                                key={s.id}
                                onClick={() => selectSubproject(p.id, s.id)}
                                title={s.name}
                                style={{
                                  display: "flex", alignItems: "center", gap: 6,
                                  padding: "5px 8px", marginLeft: 16, borderRadius: 6,
                                  cursor: "pointer", height: 24,
                                  background: selectedSubprojectId === s.id ? COLORS.borderStrong : "transparent",
                                  animation: flashSid === s.id && selectedSubprojectId !== s.id ? "ovioFlash 1.4s ease-out 0.25s" : undefined,
                                }}
                                onMouseEnter={(e) => { setHoveredId(s.id); if (selectedSubprojectId !== s.id) e.currentTarget.style.background = COLORS.selected; }}
                                onMouseLeave={(e) => { setHoveredId(null); if (selectedSubprojectId !== s.id) e.currentTarget.style.background = "transparent"; }}
                              >
                                <Disc size={13} color={selectedSubprojectId === s.id ? COLORS.text : COLORS.textTertiary} strokeWidth={1.8} />
                                <span style={{
                                  fontSize: 12.5,
                                  color: selectedSubprojectId === s.id ? COLORS.text : COLORS.text,
                                  flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                                }}>{s.name}</span>
                                {hoveredId === s.id && (
                                  <IconButton onClick={(e) => { e.stopPropagation(); startRename({ kind: "subproject", pid: p.id, id: s.id }); }} title="Rename subproject" small><Pencil size={11} /></IconButton>
                                )}
                                {hoveredId === s.id && (
                                  <IconButton onClick={(e) => { e.stopPropagation(); removeSubproject(p.id, s.id); }} title="Delete subproject" small><Trash2 size={11} /></IconButton>
                                )}
                              </div>
                            )
                          ))}
                        </div>
                        {creatingSubFor === p.id && (
                          <InlineCreateRow placeholder="Subproject name" indent={24} onConfirm={(name) => addSubprojectLocal(p.id, name)} onCancel={() => setCreatingSubFor(null)} />
                        )}
                      </div>
                  </div>
                ))}
              </div>
            )}
            {creatingProject && sidebarVisible && (
              <div style={{ animation: "ovioFadeUp 220ms ease both" }}>
                <InlineCreateRow placeholder="Project name" indent={8} onConfirm={addProject} onCancel={() => setCreatingProject(false)} />
              </div>
            )}
          </div>
        </div>

        {/* Main area */}
        {!selectedSubprojectId ? (
          <div data-tour="recorder-stage" style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 28, background: COLORS.windowBg }}>
            <div style={{
              ...stepIn(0),
              width: "min(440px, 100%)",
              backgroundColor: COLORS.surface,
              backgroundImage: COLORS.cardSheen,
              border: `1px solid ${COLORS.border}`,
              borderRadius: 16,
              boxShadow: COLORS.cardShadow,
              padding: "28px 26px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
              textAlign: "center",
            }}>
              {creatingProject && !sidebarVisible ? (
                <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 10, marginTop: 2 }}>
                  <div style={{ fontSize: 16, fontWeight: 620, color: COLORS.text, letterSpacing: "-0.02em" }}>
                    Name your new project
                  </div>
                  <input
                    autoFocus
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") { e.preventDefault(); addProject(newProjectName); }
                      if (e.key === "Escape") { setCreatingProject(false); setNewProjectName(""); }
                    }}
                    placeholder="Project name…"
                    maxLength={60}
                    aria-label="New project name"
                    style={{
                      width: "100%", height: 36, padding: "0 11px",
                      border: `1px solid ${COLORS.borderStrong}`, borderRadius: 9,
                      background: COLORS.surfaceWell, color: COLORS.text,
                      fontSize: 13, fontFamily: FONT, outline: "none",
                    }}
                  />
                  <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center" }}>
                    <button
                      onClick={() => addProject(newProjectName)}
                      style={{
                        display: "inline-flex", alignItems: "center", gap: 6,
                        background: CTA.bg, color: CTA.fg, border: "none", fontWeight: 600,
                        fontSize: 12.5, borderRadius: 9, padding: "8px 15px", cursor: "pointer",
                      }}
                    >
                      <Plus size={14} /> Create project
                    </button>
                    <button
                      onClick={() => { setCreatingProject(false); setNewProjectName(""); }}
                      style={{
                        display: "inline-flex", alignItems: "center", gap: 6,
                        background: COLORS.surfaceWell, color: COLORS.text, border: `1px solid ${COLORS.borderStrong}`,
                        fontWeight: 580, fontSize: 12.5, borderRadius: 9, padding: "8px 14px", cursor: "pointer",
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div style={{
                    width: 48, height: 48, borderRadius: "var(--ovio-radius-tile, 10px)",
                    background: COLORS.surfaceWell, border: `1px solid ${COLORS.border}`,
                    color: COLORS.text, display: "flex", alignItems: "center", justifyContent: "center",
                    marginBottom: 4,
                  }}>
                    <Mic size={20} />
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 620, color: COLORS.text, letterSpacing: "-0.02em" }}>
                    Choose a recording folder
                  </div>
                  <div style={{ color: COLORS.textSecondary, lineHeight: 1.55, fontSize: 13, maxWidth: 340 }}>
                    Pick a folder from the left explorer, jump straight into General Folder, or create a new project.
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap", justifyContent: "center" }}>
                    <button
                      onClick={() => selectSubproject(GENERAL_PROJECT_ID, GENERAL_SUB_ID)}
                      style={{
                        display: "inline-flex", alignItems: "center", gap: 6,
                        background: COLORS.surfaceWell, color: COLORS.text, border: `1px solid ${COLORS.borderStrong}`,
                        fontWeight: 580, fontSize: 12.5, borderRadius: "var(--ovio-radius-chip, 8px)", padding: "8px 14px", cursor: "pointer",
                      }}
                    >
                      <Inbox size={13} color={COLORS.textSecondary} /> Open General Folder
                    </button>
                    <button
                      onClick={() => setCreatingProject(true)}
                      style={{
                        display: "inline-flex", alignItems: "center", gap: 6,
                        background: CTA.bg, color: CTA.fg, border: "none", fontWeight: 600,
                        fontSize: 12.5, borderRadius: 9, padding: "8px 15px", cursor: "pointer",
                      }}
                    >
                      <Plus size={14} /> New project
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : folderNotesOpen ? (
          <FolderNotesView
            projectName={currentProject?.name}
            subName={currentSubproject?.name}
            sources={folderSources}
            notes={aiNotes}
            isGenerating={notesGenerating}
            progress={notesProgress}
            error={notesError}
            lastUpdated={notesLastUpdated}
            provider={notesProvider}
            onClose={exitFolderNotes}
            onRegenerate={regenerateNotes}
          />
        ) : !activeRecordingId ? (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", background: COLORS.windowBg }}>
            <div style={{ height: 52, minHeight: 52, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 22px", borderBottom: `1px solid ${COLORS.border}`, background: COLORS.surface, animation: "ovioFadeDown 280ms cubic-bezier(.22,1,.36,1) both" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: COLORS.text }}>{currentRecordings.length} recording{currentRecordings.length === 1 ? "" : "s"}</span>
                {currentRecordings.length > 0 && (
                  <span style={{ fontSize: 12, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>
                    · {formatTime(currentRecordings.reduce((acc, r) => acc + (r.duration || 0), 0))} total
                  </span>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  onClick={addFiles}
                  disabled={vaultBusy}
                  title="Attach images, PDFs and documents to this folder"
                  style={{
                    display: "flex", alignItems: "center", gap: 6, border: `1px solid ${COLORS.borderStrong}`,
                    background: COLORS.surface, color: COLORS.text,
                    fontSize: 12.5, fontWeight: 550, borderRadius: 9, padding: "6px 12px",
                    cursor: vaultBusy ? "wait" : "pointer",
                    transition: "border-color 160ms ease, background 160ms ease",
                  }}
                >
                  <Paperclip size={13} /> Add Files
                </button>
                <button
                  onClick={enterFolderNotes}
                  disabled={eligibleRecordings.length === 0}
                  title={eligibleRecordings.length === 0
                    ? "Record something first — each recording needs a transcript or AI notes to combine"
                    : `Create ONE combined note from all ${eligibleRecordings.length} recording${eligibleRecordings.length === 1 ? "" : "s"} in this folder`}
                  style={{
                    display: "flex", alignItems: "center", gap: 6, border: `1px solid ${COLORS.borderStrong}`,
                    background: COLORS.surface, color: eligibleRecordings.length === 0 ? COLORS.textTertiary : COLORS.text,
                    fontSize: 12.5, fontWeight: 550, borderRadius: 9, padding: "6px 12px",
                    cursor: eligibleRecordings.length === 0 ? "default" : "pointer",
                    opacity: eligibleRecordings.length === 0 ? 0.55 : 1,
                    transition: "border-color 160ms ease, background 160ms ease",
                  }}
                >
                  <Layers size={13} /> Combine Notes
                </button>
                <button onClick={createRecording} title="Start a new recording" style={{ display: "flex", alignItems: "center", gap: 6, border: "none", background: CTA.bg, color: CTA.fg, fontSize: 12.5, fontWeight: 600, borderRadius: 9, padding: "7px 14px", cursor: "pointer", transition: "background 160ms ease" }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = CTA.bgHover; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = CTA.bg; }}>
                  <Mic size={13} /> New Recording
                </button>
              </div>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "18px 24px" }}>
              {currentRecordings.length === 0 ? (
                <div style={{
                  background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: 14,
                  padding: "32px 24px", textAlign: "center", color: COLORS.textTertiary, fontSize: 13, lineHeight: 1.6,
                }}>
                  No recordings in this folder yet. Click <strong style={{ color: COLORS.text }}>New Recording</strong> to start capturing.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {currentRecordings.map((rec, i) => (
                    <div key={rec.id} data-rec-id={rec.id} className="ov-rec-row" onClick={() => openRecording(rec)}
                      style={{
                        ...rowIn(i),
                        animation: flyingOutId === rec.id ? "ovioFlyOut 300ms ease both" : rowIn(i).animation,
                        position: "relative",
                        display: "flex", alignItems: "center", gap: 12, padding: "13px 15px",
                        backgroundColor: COLORS.surface, backgroundImage: COLORS.cardSheen,
                        border: `1px solid ${COLORS.border}`, borderRadius: 12,
                        boxShadow: COLORS.cardShadow,
                        cursor: "pointer",
                        transition: "transform 150ms ease, border-color 150ms ease, background 150ms ease",
                      }}
                      onMouseEnter={(e) => { setHoveredId(rec.id); e.currentTarget.style.borderColor = COLORS.borderStrong; e.currentTarget.style.transform = "translateY(-1px)"; }}
                      onMouseLeave={(e) => { setHoveredId(null); e.currentTarget.style.borderColor = COLORS.border; e.currentTarget.style.transform = "translateY(0)"; }}>
                      <div style={{
                        width: 36, height: 36, borderRadius: "var(--ovio-radius-tile, 8px)",
                        background: COLORS.surfaceWell,
                        border: `1px solid ${COLORS.border}`,
                        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                      }}>
                        <Disc size={15} color={rec.aiNotes ? COLORS.text : COLORS.textTertiary} />
                      </div>
                      {renamingItem?.kind === "recording" && renamingItem.id === rec.id ? (
                        <div style={{ flex: 1, minWidth: 0 }} onClick={(e) => e.stopPropagation()}>
                          <InlineRenameRow initial={rec.label} indent={0} onConfirm={commitRename} onCancel={() => setRenamingItem(null)} />
                        </div>
                      ) : (
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 600, color: COLORS.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{rec.label}</div>
                          <div style={{ fontSize: 11.5, color: COLORS.textTertiary, marginTop: 2, display: "flex", alignItems: "center", gap: 8 }}>
                            <span>{formatDate(rec.createdAt)}</span>
                            {(rec.transcript?.length || 0) > 0 && <span>· {rec.transcript.length} lines</span>}
                          </div>
                        </div>
                      )}
                      {hoveredId === rec.id && renamingItem?.id !== rec.id && (
                        <>
                          <IconButton onClick={(e) => { e.stopPropagation(); beginMove(rec.id); }} title="Move to another folder" small><FolderInput size={12} /></IconButton>
                          <IconButton onClick={(e) => { e.stopPropagation(); startRename({ kind: "recording", sid: selectedSubprojectId, id: rec.id }); }} title="Rename recording" small><Pencil size={12} /></IconButton>
                          <IconButton onClick={(e) => { e.stopPropagation(); removeRecording(selectedSubprojectId, rec.id); }} title="Delete recording" small><Trash2 size={12} /></IconButton>
                        </>
                      )}
                      {rec.aiNotes && (
                        <span style={{
                          fontSize: 10.5, fontWeight: 560, color: COLORS.textSecondary,
                          whiteSpace: "nowrap", letterSpacing: "0.01em",
                        }}>
                          Notes ready
                        </span>
                      )}
                      <div style={{ fontSize: 12, fontWeight: 550, color: COLORS.textSecondary, fontVariantNumeric: "tabular-nums" }}>{formatTime(rec.duration || 0)}</div>
                      <ChevronRight size={15} color={COLORS.textTertiary}
                        style={{
                          opacity: hoveredId === rec.id ? 1 : 0.45,
                          transform: hoveredId === rec.id ? "translateX(2px)" : "translateX(0)",
                          transition: "opacity 160ms ease, transform 160ms ease",
                        }} />
                      {movePickFor === rec.id && (
                        <TransferModal
                          open
                          currentLabel={moveCurrentLabel}
                          targets={moveTargets}
                          onClose={() => setMovePickFor(null)}
                          onPick={(sid, name) => pickMoveTarget(rec.id, sid, name)}
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

            </div>

            {/* ===== Vault — bottom drawer, pinned at the foot of the folder view.
                Hidden until files are added or opened manually. ===== */}
            {recCfg.showVault !== false && (
              <div style={{ flexShrink: 0, padding: "0 24px 14px", background: COLORS.windowBg }}>
                <VaultSection
                  files={currentVaultFiles}
                  busy={vaultBusy}
                  open={vaultOpen}
                  onToggle={() => setVaultOpen((v) => !v)}
                  onAdd={addFiles}
                  onView={viewFile}
                  onRemove={removeFile}
                />
              </div>
            )}
          </div>
        ) : (
          <div style={{
            flex: 1, minWidth: 0, minHeight: 0, display: "flex",
            flexDirection: stageLayout.panel === "bottom" ? "column" : stageLayout.panel === "left" ? "row-reverse" : "row",
          }}>
            {/* Recording area — studio instrument card + docked notes sheet */}
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", background: tint("stage", COLORS.windowBg) }}>
            <div style={{
              flex: 1, minHeight: 0, display: "flex", flexDirection: "column", alignItems: "center",
              justifyContent: stageLayout.stage === "top" ? "flex-start" : "center",
              padding: stageLayout.stage === "top" ? "34px 24px 20px" : "24px",
              position: "relative", background: tint("stage", COLORS.windowBg),
              animation: "ovioScaleIn 380ms cubic-bezier(.22,1,.36,1) both",
            }}>
              <div style={{
                width: "min(440px, 100%)",
                backgroundColor: stageFramed ? tint("stageCard", COLORS.surface) : "transparent",
                backgroundImage: stageFramed && !stageColors.stageCard ? COLORS.cardSheen : "none",
                border: stageFramed ? `1px solid ${COLORS.border}` : "none",
                borderRadius: "var(--ovio-radius-card, 18px)",
                boxShadow: stageFramed ? COLORS.cardShadow : "none",
                padding: stageFramed ? "32px 28px 30px" : "24px 16px",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 28,
              }}>
                {/* Live engine & line readout */}
                {(recCfg.showStatusLine !== false || recCfg.showLineCount !== false) && (
                  <div style={{
                    display: "flex", alignItems: "center", justifyContent: recCfg.showStatusLine !== false ? "space-between" : "flex-end",
                    width: "100%", fontSize: 11.5, color: COLORS.textTertiary,
                  }}>
                    {recCfg.showStatusLine !== false && (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: isRecording ? COLORS.text : COLORS.textSecondary, fontWeight: 560 }}>
                        <span style={{ width: 6, height: 6, borderRadius: 2, background: isRecording ? COLORS.red : COLORS.textTertiary }} />
                        {isRecording ? (enginePending ? "Loading speech model…" : "Listening live") : transcript.length > 0 || interim ? "Paused" : "Ready"}
                      </span>
                    )}
                    {recCfg.showLineCount !== false && (
                      <span style={{ fontVariantNumeric: "tabular-nums" }}>
                        {transcript.length} {transcript.length === 1 ? "line" : "lines"}
                      </span>
                    )}
                  </div>
                )}

                {/* Precision Waveform */}
                {recCfg.waveStyle !== "hidden" && (
                  <div style={{
                    display: "flex", alignItems: "center",
                    gap: recCfg.waveStyle === "blocks" ? 5 : recCfg.waveStyle === "minimal" ? 3 : 4,
                    height: 62, animation: "ovioFadeUp 380ms cubic-bezier(.22,1,.36,1) both",
                  }}>
                    {bars.map((h, i) => (
                      <div key={i} style={{
                        width: recCfg.waveStyle === "blocks" ? 8 : recCfg.waveStyle === "minimal" ? 1.5 : 3,
                        height: recCfg.waveStyle === "blocks" ? Math.max(8, Math.round(h * 0.78)) : h,
                        borderRadius: recCfg.waveStyle === "blocks" ? 2 : 1,
                        background: isRecording ? tint("wave", COLORS.text) : COLORS.borderStrong,
                        opacity: isRecording ? (i % 2 === 0 ? 0.92 : 0.58) : 0.45,
                        transition: "height 220ms ease, background 180ms ease, opacity 180ms ease",
                      }} />
                    ))}
                  </div>
                )}

                {/* Tabular Studio Timer */}
                <div style={{
                  fontSize: timerFontSize, fontWeight: timerFontWeight, letterSpacing: "-0.02em",
                  lineHeight: 1, color: tint("timer", COLORS.text), fontVariantNumeric: "tabular-nums",
                }}>
                  {formatTime(elapsed)}
                </div>

                {/* Transport Controls */}
                <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                    <button onClick={() => setNoteOpen((o) => !o)} title="Add a note" aria-pressed={noteOpen}
                      style={{
                        width: 48, height: 48, borderRadius: "var(--ovio-radius-tile, 10px)",
                        border: `1px solid ${noteOpen ? COLORS.text : COLORS.borderStrong}`,
                        background: noteOpen ? CTA.bg : COLORS.surfaceWell,
                        color: noteOpen ? CTA.fg : COLORS.text,
                        cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                        transition: "background 150ms ease, color 150ms ease, border-color 150ms ease",
                      }}
                    >
                      <PenLine size={17} />
                    </button>
                    <span style={{ fontSize: 11, color: COLORS.textSecondary, fontWeight: 500 }}>Add note</span>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                    <div style={{ position: "relative" }}>
                      {isRecording && (
                        <>
                          <span style={{ position: "absolute", inset: 0, borderRadius: 999, border: `2px solid ${COLORS.red}`, animation: "ovioRingPulse 1.8s ease-out infinite" }} />
                          <span style={{ position: "absolute", inset: 0, borderRadius: 999, border: `2px solid ${COLORS.red}`, animation: "ovioRingPulse 1.8s ease-out 0.6s infinite" }} />
                        </>
                      )}
                      <button onClick={toggleRecording} title={isRecording ? "Pause recording" : "Start recording"} className="ov-rbtn"
                        style={{
                          width: 74, height: 74, borderRadius: 999,
                          border: `1.5px solid ${isRecording ? COLORS.red : COLORS.borderStrong}`,
                          background: tint("record", COLORS.surfaceWell),
                          cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                          boxShadow: isRecording ? "0 0 0 6px rgba(240,116,116,0.14)" : "none",
                          transition: "box-shadow 200ms ease, transform 130ms ease, border-color 150ms ease",
                          position: "relative",
                        }}
                      >
                        {isRecording ? (
                          <span key="rec" style={{ display: "flex", animation: "ovioRecordOn 260ms cubic-bezier(.22,1,.36,1) both" }}>
                            <Square size={20} fill={COLORS.red} color={COLORS.red} />
                          </span>
                        ) : (
                          <span key="pause" style={{ display: "flex", animation: "ovioRecordOff 260ms cubic-bezier(.22,1,.36,1) both" }}>
                            <div style={{ width: 24, height: 24, borderRadius: 999, background: COLORS.red }} />
                          </span>
                        )}
                      </button>
                    </div>
                    <span style={{ fontSize: 11.5, color: COLORS.textSecondary, fontWeight: 550 }}>
                      {isRecording
                        ? "Tap to pause"
                        : localModelBlocked
                          ? localModelSetup.weightsDownloading
                            ? `Downloading · ${localModelSetup.percent}%`
                            : "Setting up model…"
                          : transcript.length > 0 || elapsed > 0
                            ? "Tap to resume"
                            : "Tap to record"}
                    </span>
                  </div>

                  {recCfg.showFinishBtn !== false && (
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
                      <button
                        onClick={stopRecording}
                        disabled={!isRecording && transcript.length === 0 && !interim}
                        title="Finish and open AI Notes"
                        style={{
                          width: 48, height: 48, borderRadius: "var(--ovio-radius-tile, 10px)",
                          border: `1px solid ${COLORS.borderStrong}`,
                          background: COLORS.surfaceWell,
                          color: (!isRecording && transcript.length === 0 && !interim) ? COLORS.textTertiary : COLORS.text,
                          opacity: (!isRecording && transcript.length === 0 && !interim) ? 0.45 : 1,
                          cursor: (!isRecording && transcript.length === 0 && !interim) ? "default" : "pointer",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          transition: "background 150ms ease, border-color 150ms ease",
                        }}
                      >
                        <Sparkles size={17} />
                      </button>
                      <span style={{ fontSize: 11, color: COLORS.textSecondary, fontWeight: 500 }}>AI Notes</span>
                    </div>
                  )}
                </div>
              </div>

              {speechError && (
                <div style={{ position: "absolute", bottom: 20, fontSize: 12, color: COLORS.red, maxWidth: 440, textAlign: "center", animation: "ovioFadeUp 260ms ease both" }}>{speechError}</div>
              )}
            </div>

              <NotesSheet
                open={noteOpen}
                value={noteDraft}
                onChange={setNoteDraft}
                onClose={() => setNoteOpen(false)}
                onInsertTimestamp={insertTimestamp}
                elapsed={elapsed}
                isRecording={isRecording}
                label={label}
                textareaRef={noteInputRef}
                bgOverride={stageColors.notesBg}
              />
            </div>

            {/* Transcript / AI notes panel — side or docked, per Customize */}
            <div className="ov-rec-panel" style={{
              display: panelVisible ? "flex" : "none", flexDirection: "column",
              width: stageLayout.panel === "bottom" ? "100%" : panelWidth,
              minWidth: stageLayout.panel === "bottom" ? 0 : Math.min(panelWidth, 320),
              height: stageLayout.panel === "bottom" ? "46%" : undefined,
              borderLeft: stageLayout.panel === "left" ? "none" : stageLayout.panel === "right" ? `1px solid ${COLORS.border}` : "none",
              borderRight: stageLayout.panel === "left" ? `1px solid ${COLORS.border}` : "none",
              borderTop: stageLayout.panel === "bottom" ? `1px solid ${COLORS.border}` : "none",
              background: tint("panel", COLORS.sidebarBg),
              animation: "ovioSlideLeft 420ms cubic-bezier(.22,1,.36,1) both",
            }}>
              {/* Tabs */}
              <div data-tour="recorder-tabs" style={{ height: 48, minHeight: 48, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 10px 0 12px", borderBottom: `1px solid ${COLORS.border}`, animation: "ovioFadeDown 300ms ease both" }}>
                <div ref={tabBarRef} style={{ display: "flex", gap: 4, position: "relative", height: "100%", alignItems: "center" }}>
                  <span style={{
                    position: "absolute", bottom: 0, height: 1.5, borderRadius: 1,
                    background: COLORS.text,
                    left: tabGlow.left, width: tabGlow.width,
                    transition: "left 240ms cubic-bezier(.22,1,.36,1), width 240ms cubic-bezier(.22,1,.36,1)",
                  }} />
                  {[
                    { id: "transcript", icon: <MessageSquareText size={13} />, label: "Transcript" },
                    { id: "ai-notes", icon: <Brain size={13} />, label: "AI Notes" },
                  ].map((t) => (
                    <button key={t.id} ref={(el) => { tabRefs.current[t.id] = el; }} onClick={() => setTab(t.id)}
                      style={{
                        display: "flex", alignItems: "center", gap: 6, border: "none",
                        background: "transparent",
                        color: tab === t.id ? COLORS.text : COLORS.textTertiary,
                        fontSize: 12.5, fontWeight: tab === t.id ? 650 : 500,
                        borderRadius: 6, padding: "6px 9px", cursor: "pointer",
                        transition: "color 180ms ease",
                      }}>
                      {t.icon} {t.label}
                    </button>
                  ))}
                </div>
                <IconButton onClick={handleDownload} title="Download"><Download size={15} /></IconButton>
              </div>

              {/* Tab content */}
              <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px" }}
                ref={tab === "transcript" ? transcriptContainerRef : undefined}
                onScroll={tab === "transcript" ? handleTranscriptScroll : undefined}>

                {tab === "transcript" && (
                  transcript.length === 0 && notes.length === 0 && !interim ? (
                    <div style={{ fontSize: 13, color: COLORS.textTertiary, marginTop: 12, lineHeight: 1.6, animation: "ovioTabIn 280ms ease both" }}>
                      {isRecording ? listeningLabel : "Start recording to see a live transcript here."}
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 0, animation: "ovioTabIn 280ms ease both" }}>
                      {/* User notes — their own section pinned at the top */}
                      {notes.length > 0 && (
                        <div style={{
                          marginBottom: 14, padding: "10px 12px",
                          background: COLORS.surfaceWell, border: `1px solid ${COLORS.borderStrong}`,
                          borderLeft: `2px solid ${COLORS.text}`,
                          borderRadius: "var(--ovio-radius-panel, 10px)", maxHeight: 220, overflowY: "auto", flexShrink: 0,
                        }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 10.5, fontWeight: 650, letterSpacing: "0.06em", color: COLORS.textSecondary, marginBottom: 8, position: "sticky", top: -10, marginTop: -10, paddingTop: 10, background: COLORS.surfaceWell }}>
                            <PenLine size={11} /> NOTES
                          </div>
                          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            {notes.map((n, i) => (
                              <div key={`note-${i}`} style={{ fontSize: 13, color: COLORS.text, lineHeight: 1.5, fontStyle: "italic" }}>
                                <span style={{ fontSize: 10.5, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums", fontStyle: "normal", marginRight: 8 }}>{n.time}</span>
                                {n.text}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Transcript */}
                      {transcript.length > 0 || interim ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
                          {transcript.map((t, i) => (
                            <div key={`t-${i}`} style={{ padding: "6px 0" }}>
                              {recCfg.showTimestamps !== false && (
                                <div style={{ fontSize: 11, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums", marginBottom: 2 }}>{t.time}</div>
                              )}
                              <div style={{ fontSize: 13.5, color: tint("transcriptText", COLORS.text), lineHeight: 1.55 }}>{t.text}</div>
                            </div>
                          ))}
                          {interim && (
                            <div style={{ padding: "6px 0" }}>
                              {recCfg.showTimestamps !== false && (
                                <div style={{ fontSize: 11, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums", marginBottom: 2 }}>
                                  {new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                                </div>
                              )}
                              <div style={{ fontSize: 13.5, color: tint("transcriptText", COLORS.textSecondary), lineHeight: 1.55 }}>{interim}</div>
                            </div>
                          )}
                          <div ref={transcriptEndRef} />
                        </div>
                      ) : (
                        <div style={{ fontSize: 13, color: COLORS.textTertiary, marginTop: 12, lineHeight: 1.6 }}>
                          {isRecording ? listeningLabel : "Start recording to see a live transcript here."}
                        </div>
                      )}
                    </div>
                  )
                )}

                {tab === "ai-notes" && (
                  <div style={{ animation: "ovioTabIn 280ms ease both" }}>
                    {noApiKey ? (
                      <div style={{ textAlign: "center", padding: "32px 0", color: COLORS.textTertiary, fontSize: 13, lineHeight: 1.6 }}>
                        <Brain size={28} style={{ marginBottom: 12, opacity: 0.7 }} />
                        <div>Add your OpenRouter API key in Settings — or download a local model — to generate AI notes.</div>
                      </div>
                    ) : (
                      <>
                        {notesGenerating && <GeneratingPanel progress={notesProgress} />}

                        {notesLastUpdated && (
                          <div className="ai-notes-content" style={{ marginBottom: 14 }}>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, rowGap: 6, flexWrap: "wrap", marginBottom: 6 }}>
                              <span style={{ fontSize: 11, color: COLORS.textTertiary, whiteSpace: "nowrap" }}>Updated {timeSince(notesLastUpdated)}</span>
                              <AiNotesToolbar aiNotes={aiNotes} onRegenerate={regenerateNotes} isGenerating={notesGenerating} providerLabel={notesProvider} />
                            </div>
                          </div>
                        )}

                        {notesGenerating && !aiNotes && !notesError && (
                          <div style={{ padding: "32px 0", textAlign: "center", color: COLORS.textTertiary, fontSize: 13 }}>
                            Generating in-depth summary from your transcript…
                          </div>
                        )}

                        {notesError && (
                          <div style={{ padding: "12px", background: "rgba(255,93,93,0.12)", borderRadius: 8, color: COLORS.red, fontSize: 12, marginBottom: 12 }}>{notesError}</div>
                        )}

                        {aiNotes && (
                          <div className="ai-notes-content" style={{ paddingTop: notesLastUpdated ? 0 : 4 }}>
                            {renderAiNotesFormatted(aiNotes)}
                          </div>
                        )}

                        {!aiNotes && !notesGenerating && !notesError && transcript.length === 0 && (
                          <div style={{ padding: "32px 0", textAlign: "center", color: COLORS.textTertiary, fontSize: 13, lineHeight: 1.6 }}>
                            Start recording — AI notes will be generated automatically from your transcript.
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* AI Chat — answers from this recording or the whole library */}
              {recCfg.showAskBar !== false && (
              <div data-tour="recorder-ask" style={{ borderTop: `1px solid ${COLORS.border}`, marginTop: "auto" }}>
                {aiOpen && (
                  <div style={{ maxHeight: 260, overflowY: "auto", padding: "12px 16px 4px", display: "flex", flexDirection: "column", gap: 10, animation: "ovioFadeUp 260ms cubic-bezier(.22,1,.36,1) both" }}>
                    {aiMessages.length === 0 && !aiLoading && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "4px 0 6px" }}>
                        <div style={{ fontSize: 12, color: COLORS.textTertiary, textAlign: "center" }}>
                          {askScope === "library"
                            ? `Ask across ${allRecordings.length} recording${allRecordings.length === 1 ? "" : "s"} in your library`
                            : "Ask anything about this recording"}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 5, justifyContent: "center" }}>
                          {(askScope === "library" ? LIBRARY_PROMPTS : RECORDING_PROMPTS).map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => handleAskAI(prompt)}
                              style={{
                                border: `1px solid ${COLORS.border}`, background: COLORS.surface,
                                color: COLORS.textSecondary, borderRadius: 7,
                                padding: "5px 9px", fontSize: 11, fontFamily: FONT,
                                cursor: "pointer", transition: "border-color 150ms ease, color 150ms ease",
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.color = COLORS.text; }}
                              onMouseLeave={(e) => { e.currentTarget.style.color = COLORS.textSecondary; }}
                            >
                              {prompt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {aiMessages.map((m, i) => (
                      <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: m.role === "user" ? "flex-end" : "flex-start", gap: 5 }}>
                        <div style={{
                          maxWidth: "85%", padding: "8px 12px", borderRadius: "var(--ovio-radius-panel, 12px)",
                          fontSize: 12.5, lineHeight: 1.5,
                          background: m.role === "user" ? CTA.bg : COLORS.surface2,
                          border: m.role === "user" ? "none" : `1px solid ${COLORS.border}`,
                          color: m.role === "user" ? CTA.fg : COLORS.text,
                          borderBottomRightRadius: m.role === "user" ? 4 : 12,
                          borderBottomLeftRadius: m.role === "user" ? 12 : 4,
                          whiteSpace: "pre-wrap",
                          animation: m.role === "user" ? "ovioChatInUser 260ms cubic-bezier(.22,1,.36,1) both" : "ovioChatInBot 300ms cubic-bezier(.22,1,.36,1) both",
                        }}>{m.content}</div>
                        {m.role === "assistant" && m.sources?.length > 0 && (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 4, maxWidth: "85%" }}>
                            {m.sources.slice(0, 6).map((src) => (
                              <button
                                key={`${src.id}-${src.n}`}
                                type="button"
                                onClick={() => openSource(src)}
                                title={`Open "${src.label}"`}
                                style={{
                                  display: "inline-flex", alignItems: "center", gap: 5,
                                  border: `1px solid ${COLORS.border}`, background: "transparent",
                                  color: COLORS.textSecondary, borderRadius: 5,
                                  padding: "3px 7px", fontSize: 10.5, fontFamily: FONT,
                                  cursor: "pointer", maxWidth: 190,
                                }}
                              >
                                <span style={{ color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>{src.n}</span>
                                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{src.label}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                    {aiLoading && (
                      <div style={{ fontSize: 12, color: COLORS.textTertiary, padding: "6px 0" }}>
                        {askScope === "library" ? `Reading ${allRecordings.length} recording${allRecordings.length === 1 ? "" : "s"}…` : "Generating answer…"}
                      </div>
                    )}
                    <div ref={aiEndRef} />
                  </div>
                )}

                {aiOpen && (
                  <div style={{ display: "flex", gap: 3, padding: "0 12px 2px" }}>
                    {[
                      { id: "recording", label: "This recording" },
                      { id: "library", label: `All recordings${allRecordings.length ? ` · ${allRecordings.length}` : ""}` },
                    ].map((scope) => {
                      const on = askScope === scope.id;
                      return (
                        <button
                          key={scope.id}
                          type="button"
                          onClick={() => setAskScope(scope.id)}
                          style={{
                            border: "none", borderRadius: "var(--ovio-radius-chip, 6px)", padding: "4px 8px",
                            background: on ? COLORS.surfaceWell : "transparent",
                            color: on ? COLORS.text : COLORS.textTertiary,
                            fontSize: 10.5, fontWeight: on ? 650 : 500, fontFamily: FONT,
                            cursor: "pointer", transition: "background 150ms ease, color 150ms ease",
                          }}
                        >
                          {scope.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="ov-rec-ask" style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px" }}>
                  <button onClick={() => setAiOpen((o) => !o)} title={aiOpen ? "Hide chat" : "Show chat"}
                    style={{ width: 28, height: 28, borderRadius: 7, border: "none", background: COLORS.surface, color: aiOpen ? COLORS.textTertiary : COLORS.textSecondary, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "background 150ms ease, color 150ms ease" }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = COLORS.surface3; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = COLORS.surface; }}>
                    {aiOpen ? <X size={13} /> : <Sparkles size={13} />}
                  </button>
                  <input value={aiInput} onChange={(e) => setAiInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && aiInput.trim()) handleAskAI(); }}
                    placeholder={askScope === "library" ? "Ask across all recordings…" : "Ask a question about this recording…"}
                    aria-label={askScope === "library" ? "Ask across all recordings" : "Ask about this recording"}
                    style={{ flex: 1, border: "none", outline: "none", fontSize: 12.5, fontFamily: FONT, color: COLORS.text, background: "transparent", padding: "4px 0" }} />
                  <button onClick={handleAskAI} disabled={!aiInput.trim() || aiLoading}
                    style={{ width: 28, height: 28, borderRadius: "var(--ovio-radius-chip, 7px)", border: "none", background: aiInput.trim() ? CTA.bg : COLORS.border, color: aiInput.trim() ? CTA.fg : COLORS.textTertiary, cursor: aiInput.trim() ? "pointer" : "default", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "background 150ms ease" }}>
                    <Send size={12} />
                  </button>
                </div>
              </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Vault fullscreen viewer (images / PDFs / text) */}
      {vaultLightbox?.file && (
        <VaultLightbox
          payload={vaultLightbox}
          onClose={() => setVaultLightbox(null)}
          onRemove={removeFile}
        />
      )}

      {/* Move-to-folder confirmation toast */}
      {moveToast && (
        <div style={{
          position: "fixed", bottom: 28, left: "50%", transform: "translateX(-50%)",
          zIndex: 400, display: "flex", alignItems: "center", gap: 8,
          background: COLORS.text, color: COLORS.windowBg, fontSize: 12.5, fontWeight: 500,
          borderRadius: 10, padding: "9px 14px", boxShadow: "0 6px 18px rgba(0,0,0,0.16)",
          pointerEvents: "none", animation: "ovioToastIn 260ms cubic-bezier(.22,1,.36,1) both, ovioFadeOut 200ms ease 2200ms both",
        }}>
          <Check size={13} style={{ flexShrink: 0 }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 380 }}>
            Moved to {moveToast}
          </span>
        </div>
      )}

      {/* "Please wait" popup: shown when record is pressed before the local
          model finished installing/downloading. Live stage + percentage. */}
      {modelWaitOpen && (
        <ModelSetupModal
          setup={localModelSetup}
          onClose={() => setModelWaitOpen(false)}
          onReady={() => {
            setModelWaitOpen(false);
            if (!isRecording) {
              setIsRecording(true);
              setAutoScroll(true);
              startTranscription();
            }
          }}
        />
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ""}
        message={confirmState?.message || ""}
        confirmLabel="Delete"
        danger
        onConfirm={() => confirmState?.onConfirm?.()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
