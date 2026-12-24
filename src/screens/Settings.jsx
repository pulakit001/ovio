import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  IconClose as X,
  IconPlus as Plus,
  IconTrash as Trash2,
  IconCheck as Check,
  IconDownload as Download,
  IconUpload as Upload,
  IconStorage as Server,
  IconDoc as ScrollText,
  IconMic as Mic,
  IconCommand as Sparkles,
  IconPalette as Palette,
  IconStorage as HardDrive,
  IconShield as Shield,
  IconHome as Home,
  IconMessage as MessageSquare,
  IconTune as SlidersHorizontal,
  IconChecklist as ListChecks,
  IconBook as BookOpen,
  IconGrid as LayoutGrid,
} from "../ui/icons";
import { verifyOpenRouterKey } from "../services/verifyKeys";
import { OPENROUTER_MODEL_OPTIONS } from "../services/openrouterCore";
import { FONT, COLORS, CTA, RADIUS, TYPE, themeSwitchFx } from "../ui/theme";
import { ConfirmModal, PageHeader } from "../ui/kit";
import { ThemeGrid } from "../ui/themePicker";
import { useSettings } from "../context/SettingsContext";
import { STT_LANGUAGES, STT_MODELS, normalizeCustomization, normalizeTranscription } from "../ui/customization";
import Customize from "./Customize";
import AIConfigure from "./AIConfigure";

function genId() {
  return Math.random().toString(36).slice(2, 10);
}

// Keyframes + the grouped-list language for the settings page.
const SETTINGS_CSS = `
@keyframes ovioSettingsIn {
  from { opacity: 0; transform: translateY(14px); filter: blur(4px); }
  to { opacity: 1; transform: translateY(0); filter: blur(0); }
}
@keyframes ovioSettingsOut {
  from { opacity: 1; transform: translateY(0); }
  to { opacity: 0; transform: translateY(14px); }
}
@keyframes ovioOverlayIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes ovioOverlayOut {
  from { opacity: 1; }
  to { opacity: 0; }
}
.ovio-settings-rail-item {
  appearance: none; width: 100%; display: flex; align-items: center; gap: 8px;
  border: none; border-radius: 6px; padding: 7px 9px; background: transparent;
  font-family: inherit; font-size: 12.5px; font-weight: 500; text-align: left;
  cursor: pointer; transition: background 150ms ease, color 150ms ease;
}
.ovio-settings-rail-item:hover { background: var(--ovio-surface2); }
@media (max-width: 760px) {
  .ovio-settings-rail {
    width: 100% !important; flex-direction: row !important; overflow-x: auto;
    padding: 10px 12px !important; border-right: none !important;
    border-bottom: 1px solid var(--ovio-border);
  }
  .ovio-settings-body { flex-direction: column !important; }
}
`;

// ----- Grouped-list primitives (macOS System Settings language) ----------
// A section = one quiet small-caps label + ONE flat surface containing rows
// separated by hairlines. No card-per-control, no borders around borders.
// Order is the page's reading order: the everyday settings first, the AI
// tuning next, and the look-and-feel customization last.
const RAIL = [
  {
    label: "Settings",
    items: [
      { id: "transcription", label: "Transcription", icon: Mic },
      { id: "notes", label: "AI notes", icon: Sparkles },
      { id: "appearance", label: "Appearance", icon: Palette },
      { id: "data", label: "Data", icon: HardDrive },
      { id: "privacy", label: "Privacy & legal", icon: Shield },
    ],
  },
  {
    label: "AI Configure",
    items: [
      { id: "ai-skills", label: "Skills", icon: Sparkles },
      { id: "ai-instructions", label: "Instructions", icon: MessageSquare },
      { id: "ai-voice", label: "Depth & voice", icon: SlidersHorizontal },
      { id: "ai-filters", label: "Include & skip", icon: ListChecks },
      { id: "ai-prompt", label: "Prompt", icon: BookOpen },
    ],
  },
  {
    label: "Customize",
    items: [
      { id: "customize-shell", label: "Shell & style", icon: LayoutGrid },
      { id: "customize-home", label: "Home screen", icon: Home },
      { id: "customize-record", label: "Record screen", icon: Mic },
      { id: "customize-theme", label: "Theme", icon: Palette },
    ],
  },
];
function Group({ id, label, children, hidden }) {
  return (
    <div id={id ? `settings-${id}` : undefined} data-settings-section={id} style={{ display: hidden ? "none" : undefined, marginBottom: 30 }}>
      {label && (
        <div style={{
          fontSize: TYPE.eyebrow, fontWeight: 600, letterSpacing: "0.14em",
          textTransform: "uppercase", color: COLORS.textTertiary, margin: "0 0 10px 2px",
        }}>{label}</div>
      )}
      <div style={{
        border: `1px solid ${COLORS.border}`, borderRadius: RADIUS.panel,
        backgroundColor: COLORS.surface, backgroundImage: COLORS.cardSheen,
        boxShadow: COLORS.cardShadow, overflow: "hidden",
      }}>
        {children}
      </div>
    </div>
  );
}

// One row: title (+optional sub) left, control right. `stack` renders the
// control UNDER the title (wide controls: textareas, chip rows, model lists).
function Row({ title, sub, children, onClick, last, stack }) {
  return (
    <div
      onClick={onClick}
      style={{
        display: "flex", alignItems: stack ? "flex-start" : "center", gap: 12,
        padding: "14px 18px", cursor: onClick ? "pointer" : "default",
        borderBottom: last ? "none" : `1px solid ${COLORS.border}`,
        transition: "background 140ms ease",
        background: "transparent",
      }}
      onMouseEnter={(e) => { if (onClick) e.currentTarget.style.background = COLORS.surface2; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
    >
      <div style={{ flex: 1, minWidth: 0, width: stack ? "100%" : undefined }}>
        <div style={{ fontSize: 14, fontWeight: 500, color: COLORS.text }}>{title}</div>
        {sub && <div style={{ fontSize: 12, color: COLORS.textTertiary, marginTop: 3, lineHeight: 1.55 }}>{sub}</div>}
        {stack && children}
      </div>
      {!stack && children}
    </div>
  );
}

// Flat segmented control — one surface, the selected segment lifts. The
// workhorse for every binary/ternary choice on the page.
function Seg({ options, value, onChange, small }) {
  return (
    <div style={{
      display: "inline-flex", background: COLORS.surface2,
      borderRadius: 8, padding: 2, flexShrink: 0,
    }}>
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button key={o.value} onClick={() => onChange(o.value)}
            style={{
              display: "inline-flex", alignItems: "center", gap: 5,
              border: "none", borderRadius: 6, padding: small ? "3px 10px" : "4px 13px",
              cursor: "pointer", fontFamily: FONT,
              fontSize: small ? 11.5 : 12, fontWeight: on ? 600 : 500,
              background: on ? COLORS.surface : "transparent",
              color: on ? COLORS.text : COLORS.textSecondary,
              boxShadow: on ? "0 1px 3px rgba(0,0,0,0.18)" : "none",
              transition: "background 150ms ease, color 150ms ease",
            }}>
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

// 1.2 GB — same units the download popup reports.
const fmtGb = (bytes) => (bytes ? `${(bytes / 1073741824).toFixed(1)} GB` : "");

// Plain-language meaning of the accuracy slider, so it is not a bare number.
function accuracyNote(value) {
  if (value < 25) return "Short decode windows. Lowest CPU, fastest partials, best for long recordings on battery.";
  if (value < 50) return "Lean windows. Lighter compute with good live feedback.";
  if (value < 80) return "Balanced: more context per decode and still streams comfortably.";
  return "Long windows, most context per decode. Best wording, heaviest compute.";
}

// Quiet text-link used for inline actions inside rows (Install engine,
// Download model…).
function TextAction({ onClick, children, danger }) {
  return (
    <span
      onClick={onClick}
      style={{
        fontSize: 11.5, fontWeight: 600, cursor: "pointer",
        color: danger ? COLORS.red : COLORS.textSecondary, whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

// Attach display/status fields (mask + hasKey) so KeyRow can show whether a
// key actually holds a value instead of always rendering "no key". Respects
// the locked/masked state computed by the main process (a stored key whose
// value could not be decrypted shows as "re-enter key", never as "no key").
function withKeyStatus(k) {
  const key = k.key || "";
  return {
    ...k,
    hasKey: !!key || !!k.locked,
    masked: k.masked || (key ? `${key.slice(0, 4)}...${key.slice(-4)}` : ""),
    locked: !!k.locked,
  };
}

function KeyRow({ entry, provider, onUpdate, onRemove, onToggle, last }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [status, setStatus] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const verify = async () => {
    setVerifying(true);
    setStatus(null);
    const res = await verifyOpenRouterKey(value);
    setStatus(res);
    setVerifying(false);
    if (res.ok) {
      onUpdate({ ...entry, key: value, name: entry.name || "Key" });
      setEditing(false);
    }
  };

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 18px", borderBottom: last ? "none" : `1px solid ${COLORS.border}` }}>
      <button onClick={() => onToggle(entry.id)} title="Toggle active" role="switch" aria-checked={entry.active} aria-pressed={entry.active}
        style={{ position: "relative", width: 30, height: 18, borderRadius: 9, border: "none", flexShrink: 0, cursor: "pointer", background: entry.active ? COLORS.text : COLORS.borderStrong, transition: "background 150ms ease" }}>
        <div style={{
          position: "absolute", top: 2, width: 14, height: 14, borderRadius: 999, background: "#fff",
          left: entry.active ? 14 : 2, transition: "left 150ms ease",
        }} />
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        {editing ? (
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input autoFocus value={value} onChange={(e) => { setValue(e.target.value); setStatus(null); }}
              placeholder="sk-or-v1-..."
              style={{ flex: 1, border: `1px solid ${COLORS.borderStrong}`, outline: "none", fontSize: 12, fontFamily: FONT, color: COLORS.text, background: COLORS.surface, borderRadius: 6, padding: "6px 8px" }} />
            <button onClick={verify} disabled={verifying || !value.trim()}
              style={{ border: `1px solid ${COLORS.borderStrong}`, background: COLORS.surface2, color: COLORS.text, fontSize: 11, fontWeight: 600, borderRadius: 6, padding: "6px 10px", cursor: "pointer", fontFamily: FONT }}>
              {verifying ? "…" : "Save"}
            </button>
            {status && (
              <span style={{ fontSize: 11, color: status.ok ? COLORS.textSecondary : COLORS.red }}>{status.ok ? "✓" : "✗"}</span>
            )}
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 12.5, fontWeight: 500, color: entry.active ? COLORS.text : COLORS.textTertiary }}>{entry.name || "Key"}</span>
            <span style={{ fontSize: 11, color: COLORS.textTertiary, fontFamily: "monospace" }}>{entry.masked || (entry.hasKey ? "••••" : "no key")}</span>
          </div>
        )}
      </div>
      <button onClick={() => setEditing((e) => !e)} style={{ border: "none", background: "transparent", color: COLORS.textSecondary, cursor: "pointer", padding: 4 }}>
        <Server size={13} />
      </button>
      <button onClick={() => onRemove(entry.id)} style={{ border: "none", background: "transparent", color: COLORS.textTertiary, cursor: "pointer", padding: 4 }}>
        <Trash2 size={13} />
      </button>
    </div>
  );
}

export default function Settings({ onNavigate, projects = [], section: controlledSection, onSectionChange, mode, setMode, localSttModel, setLocalSttModel, aiProvider, setAiProvider, localLlmModel, setLocalLlmModel, openrouterModel, setOpenrouterModel, setFullyLocal, onExport, onImport, onClearAll, onKeysChanged, onReplayTour }) {
  const { settings: ctxSettings, update: updateSettings } = useSettings();
  const activeCloudModel = openrouterModel ?? ctxSettings?.openrouterModel ?? "auto";
  const isPresetCloudModel = OPENROUTER_MODEL_OPTIONS.some((o) => o.id === activeCloudModel);
  const [customModelDraft, setCustomModelDraft] = useState(isPresetCloudModel ? "" : activeCloudModel);
  useEffect(() => {
    const known = OPENROUTER_MODEL_OPTIONS.some((o) => o.id === activeCloudModel);
    if (!known && activeCloudModel) setCustomModelDraft(activeCloudModel);
  }, [activeCloudModel]);
  const saveCloudModel = async (nextId) => {
    const clean = (nextId || "auto").trim() || "auto";
    setOpenrouterModel?.(clean);
    try {
      await updateSettings({ openrouterModel: clean });
      onKeysChanged?.();
    } catch {}
  };
  const [openrouterKeys, setOpenrouterKeys] = useState([]);
  const [loadingKeys, setLoadingKeys] = useState(true);
  const [showAddOr, setShowAddOr] = useState(false);
  const [newOr, setNewOr] = useState("");
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [localLlmStates, setLocalLlmStates] = useState([]);
  const fileInputRef = { current: null };

  // ---- New settings-tab state (all persisted through the settings backend) ----
  // UI animations level: "full" | "reduced" | "off"
  const [animLevel, setAnimLevel] = useState(ctxSettings?.animations || "full");
  // The selected rail item lives in App so leaving Settings for the Recorder
  // and coming back lands on the same tab instead of resetting to the top.
  const [localSection, setLocalSection] = useState("transcription");
  const section = controlledSection || localSection;
  const setSection = onSectionChange || setLocalSection;
  const scrollRef = useRef(null);
  // Two-press reset for the whole Customize model.
  const [resetCustomize, setResetCustomize] = useState(false);
  // Transcription: accuracy slider + per-model pinned language.
  const [transcription, setTranscription] = useState(() => normalizeTranscription(ctxSettings?.transcription));
  useEffect(() => {
    setTranscription(normalizeTranscription(ctxSettings?.transcription));
  }, [ctxSettings?.transcription]);
  const resetCustomization = async () => {
    if (!resetCustomize) {
      setResetCustomize(true);
      setTimeout(() => setResetCustomize(false), 4000);
      return;
    }
    setResetCustomize(false);
    try {
      await updateSettings({ customization: normalizeCustomization({}) });
      onKeysChanged?.();
    } catch {}
  };

  const saveTranscription = async (next) => {
    const clean = normalizeTranscription(next);
    setTranscription(clean);
    try { await updateSettings({ transcription: clean }); } catch {}
  };
  // Legal (Terms & Conditions) modal.
  const [legalOpen, setLegalOpen] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  // Anonymous launch ping (Privacy).
  const [usageStats, setUsageStats] = useState(ctxSettings?.usageStats !== false);
  useEffect(() => { setUsageStats(ctxSettings?.usageStats !== false); }, [ctxSettings?.usageStats]);

  const saveUsageStats = async (on) => {
    setUsageStats(on);
    try {
      await updateSettings({ usageStats: on });
    } catch {}
  };

  const saveAnimations = async (level) => {
    setAnimLevel(level);
    try {
      await updateSettings({ animations: level });
      onKeysChanged?.();
    } catch {}
  };

  // Theme mode: persisted instantly; App's applyTheme effect re-skins the
  // whole app on the next render (live COLORS object).
  const [themeMode, setThemeMode] = useState(ctxSettings?.theme || "light");
  useEffect(() => { setThemeMode(ctxSettings?.theme || "light"); }, [ctxSettings?.theme]);
  const saveTheme = async (mode, event) => {
    setThemeMode(mode);
    themeSwitchFx(mode, event);
    try {
      await updateSettings({ theme: mode });
      onKeysChanged?.();
    } catch {}
  };

  const refreshKeys = async () => {
    if (window.settingsAPI) {
      const plain = await window.settingsAPI.getPlain();
      setOpenrouterKeys((plain.openrouterKeys || []).map(withKeyStatus));
    }
    setLoadingKeys(false);
  };

  useEffect(() => {
    refreshKeys();
  }, []);

  // Local models are downloaded and run by Ovio itself. No daemon is needed.
  const refreshLocalLlm = useCallback(async () => {
    try { setLocalLlmStates(await window.electronAPI?.localLlm?.status?.() || []); } catch {}
  }, []);
  useEffect(() => { refreshLocalLlm(); }, [refreshLocalLlm]);
  useEffect(() => {
    const off = window.electronAPI?.localLlm?.onDownloadProgress?.(() => refreshLocalLlm());
    return off;
  }, [refreshLocalLlm]);
  const downloadLocalLlm = (id) => {
    setLocalLlmModel(id);
    window.electronAPI?.localLlm?.download?.(id).then(refreshLocalLlm).catch(refreshLocalLlm);
  };

  const [parakeetStatus, setParakeetStatus] = useState(null);
  const refreshModelStatus = async () => {
    if (window.electronAPI?.parakeetAPI?.status) {
      try { setParakeetStatus(await window.electronAPI.parakeetAPI.status()); } catch {}
    }
  };
  useEffect(() => { refreshModelStatus(); }, []);
  useEffect(() => {
    if (!window.electronAPI?.parakeetAPI?.onStatus) return;
    const off = window.electronAPI.parakeetAPI.onStatus((st) => setParakeetStatus(st));
    return off;
  }, []);
  // Hindi pack: Qwen3-ASR + NLLB translation model.
  const startHindiPackSetup = () => {
    const api = window.electronAPI?.parakeetAPI;
    if (!api?.setupHindiPack) return;
    api.setupHindiPack()
      .then(refreshModelStatus)
      .catch(refreshModelStatus);
  };
  // One press for the whole install: the engine and the model file are two
  // separate downloads, and asking for them in sequence made people press
  // "download" twice before Parakeet was usable.
  const startParakeetSetup = (modelId = "parakeet") => {
    const api = window.electronAPI?.parakeetAPI;
    if (!api) return;
    const run = api.setup
      ? api.setup(modelId)
      : Promise.allSettled([api.installEngine?.(), api.downloadWeights?.(modelId)]);
    run.then(refreshModelStatus).catch(refreshModelStatus);
  };

  // Settings is a tab now: every change persists immediately (each control
  // also saves on its own). `save` remains the explicit flush + feedback.
  const save = async () => {
    try {
      const res = await window.settingsAPI.update({
        mode: mode ?? "local",
        localSttModel: localSttModel ?? "parakeet",
        aiProvider: aiProvider ?? "cloud",
        localLlmModel: localLlmModel ?? "qwen3-8b",
        openrouterModel: activeCloudModel,
      });
      if (!res || res.ok === false) throw new Error(res?.error || "Failed to save settings");
      setSaveError("");
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
      // Re-sync the running app (context settings) with what was just saved so
      // the new mode / provider takes effect immediately.
      onKeysChanged?.();
    } catch (err) {
      setSaved(false);
      setSaveError(err.message || "Failed to save settings");
      console.warn("Settings save failed:", err?.message || err);
    }
  };

  // As a tab, Settings auto-saves — Escape returns to the Dashboard.
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onNavigate?.("dashboard"); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Adding a cloud key while "Fully Local" is selected means the user expects
  // their key to actually be used — switch to cloud. Previously the provider silently stayed localOnly,
  // so notes and chat ignored the brand-new key and "kept failing".
  const switchToCloudIfLocal = () => {
    if ((aiProvider || "cloud") === "localOnly") setAiProvider?.("cloud");
  };

  const addOr = async () => {
    if (!newOr.trim()) return;
    const entry = withKeyStatus({ id: genId(), name: `Key ${openrouterKeys.length + 1}`, active: true, key: newOr.trim() });
    const updated = [...openrouterKeys, entry];
    await window.settingsAPI.update({ openrouterKeys: updated.map((k) => ({ id: k.id, name: k.name, active: k.active, key: k.key })) });
    setOpenrouterKeys(updated);
    setShowAddOr(false);
    setNewOr("");
    switchToCloudIfLocal();
    onKeysChanged?.();
  };

  const updateKey = async (_provider, entry) => {
    const updated = openrouterKeys.map((k) => (k.id === entry.id ? entry : k));
    setOpenrouterKeys(updated);
    await window.settingsAPI.update({ openrouterKeys: updated.map((k) => ({ id: k.id, name: k.name, active: k.active, key: k.key })) });
    onKeysChanged?.();
  };

  const removeKey = async (_provider, id) => {
    const updated = openrouterKeys.filter((k) => k.id !== id);
    setOpenrouterKeys(updated);
    await window.settingsAPI.update({ openrouterKeys: updated.map((k) => ({ id: k.id, name: k.name, active: k.active, key: k.key })) });
    onKeysChanged?.();
  };

  const toggleKey = async (_provider, id) => {
    const updated = openrouterKeys.map((k) => (k.id === id ? { ...k, active: !k.active } : k));
    setOpenrouterKeys(updated);
    await window.settingsAPI.update({ openrouterKeys: updated.map((k) => ({ id: k.id, name: k.name, active: k.active, key: k.key })) });
    onKeysChanged?.();
  };

  // Every section is reached from the rail. Standard sections share one
  // scrolling column; Customize and AI Configure render their own screens
  // with the chosen sub-section, so there is only one Settings surface.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTo({ top: 0 });
  }, [section]);

  const isCustomize = section.startsWith("customize-");
  const isAi = section.startsWith("ai-");
  const customizeSection = section.slice("customize-".length);
  const aiSection = section.slice("ai-".length);

  return (
    <div data-tour="settings" style={{
      flex: 1, display: "flex", gap: 16, overflow: "hidden", background: "transparent", fontFamily: FONT,
      padding: "18px 22px 20px", minWidth: 0,
    }}>
      <style>{SETTINGS_CSS}</style>

      {/* Settings sidebar — one rail item per section, scroll-linked.
          Customize is a full two-sidebar live editor, so it hides this rail. */}
      {!isCustomize && (
      <aside
        className="ovio-settings-rail"
        style={{
          width: 224, minWidth: 224, padding: "12px 10px 16px", boxSizing: "border-box",
          border: `1px solid ${COLORS.border}`, borderRadius: RADIUS.panel,
          backgroundColor: COLORS.surface, backgroundImage: COLORS.cardSheen,
          boxShadow: COLORS.cardShadow,
          display: "flex", flexDirection: "column", gap: 2, overflowY: "auto", flexShrink: 0,
          animation: "ovioSettingsIn 320ms cubic-bezier(.16,1,.3,1) both",
        }}
      >
        {RAIL.map((group) => (
          <div key={group.label}>
            <div style={{
              fontSize: 10, fontWeight: 650, letterSpacing: "0.11em",
              textTransform: "uppercase",
              color: COLORS.textTertiary,
              padding: "0 9px", margin: "12px 0 5px",
            }}>{group.label}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="ovio-settings-rail-item"
                  onClick={() => setSection(item.id)}
                  aria-current={active}
                  style={{
                    position: "relative",
                    borderRadius: "var(--ovio-radius-chip, 8px)",
                    background: active ? COLORS.navActiveBg : "transparent",
                    color: active ? COLORS.text : COLORS.textSecondary,
                    fontWeight: active ? 620 : 500,
                  }}
                >
                  <Icon size={14} color={active ? COLORS.text : COLORS.textTertiary} />
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      style={{
                        position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)",
                        width: 2.5, height: 14, borderRadius: 1, background: COLORS.text,
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </aside>
      )}

      {isCustomize ? (
        <Customize
          embedded
          projects={projects}
          section={customizeSection}
          onSectionChange={(id) => setSection(`customize-${id}`)}
          onBack={() => setSection("appearance")}
        />
      ) : isAi ? (
        <AIConfigure embedded section={aiSection} />
      ) : (
      <div ref={scrollRef} style={{ flex: 1, overflowY: "auto", minWidth: 0 }}>
      {/* Single centered column of grouped rows */}
      <div style={{
        width: 680, maxWidth: "94%", margin: "0 auto",
        padding: "4px 0 72px",
        animation: "ovioSettingsIn 520ms cubic-bezier(.16,1,.3,1) both",
      }} key="settings-page">
        <PageHeader breadcrumb={["Workspaces", "Settings"]} title="Settings" />

        {/* ===== 1 · Transcription ===== */}
        <Group id="transcription" hidden={section !== "transcription"} label="Transcription">
          {/* Transcription is on-device only by design — there is no cloud STT
              toggle to configure. AI Notes (below) is the cloud-capable part. */}
          {window.electronAPI && (
            <Row title="Local model" last stack>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, width: "100%", marginTop: 6 }}>
                {(() => {
                  const pk = parakeetStatus;
                  const engineReady = pk?.engine?.state === "ready";
                  const engineInstalling = pk?.engine?.state === "installing";
                  const engineError = pk?.engine?.state === "error";
                  // Per-model status (the top-level `weights` only describes
                  // whichever model the sidecar is currently serving).
                  const parakeetEntry = (pk?.models || []).find((m) => m.id === "parakeet") || null;
                  const downloaded = parakeetEntry ? parakeetEntry.downloaded : pk?.weights?.downloaded;
                  const downloading = parakeetEntry ? parakeetEntry.downloading : pk?.weights?.downloading;
                  const progress = Math.round(((parakeetEntry ? parakeetEntry.progress : pk?.weights?.progress) || 0) * 100);
                  const pkSelected = localSttModel === "parakeet";
                  const modelRow = (sel, title, desc, statusColor, statusText, onClick, extra) => (
                    <div
                      onClick={onClick}
                      style={{
                        display: "flex", alignItems: "center", gap: 12,
                        border: `1px solid ${sel ? COLORS.borderStrong : COLORS.border}`,
                        
                        background: sel ? COLORS.selected : COLORS.surface,
                        borderRadius: 8, padding: "9px 12px", cursor: "pointer",
                        transition: "border-color 150ms ease",
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: COLORS.text }}>
                          {title}
                          {extra}
                        </div>
                        <div style={{ fontSize: 10.5, color: COLORS.textTertiary, marginTop: 1 }}>{desc}</div>
                      </div>
                      <div style={{ fontSize: 10.5, fontWeight: 500, color: statusColor, textAlign: "right" }}>
                        {statusText}
                      </div>
                    </div>
                  );
                  return (
                    <>
                      {modelRow(
                        pkSelected,
                        "Parakeet-TDT v3",
                        downloading
                          ? `25 European languages · ${fmtGb(parakeetEntry?.received) || "0.0 GB"} of ${fmtGb(parakeetEntry?.total) || "~2.5 GB"}`
                          : "25 European languages · best for English",
                        downloading || engineInstalling ? COLORS.textSecondary : engineError ? COLORS.red : COLORS.textTertiary,
                        engineError ? "Engine error"
                          : downloading ? `Downloading… ${progress}%`
                          : engineInstalling ? "Installing engine… 5–15 min"
                          : !engineReady ? "Engine not installed"
                          : downloaded ? (pk?.server?.running && pk?.active === "parakeet" ? "Ready · streaming" : "Ready")
                          : `Not downloaded · ${pk?.sizeLabel || "~2.5 GB"}`,
                        () => setLocalSttModel("parakeet"),
                        null,
                      )}
                      {pkSelected && !(engineReady && downloaded) && !downloading && !engineInstalling && (
                        <div style={{ fontSize: 11, color: COLORS.textSecondary, padding: "0 2px" }}>
                          <TextAction onClick={startParakeetSetup}>
                            {engineError ? "Try again" : engineReady ? `Download ${pk?.sizeLabel || "~2.5 GB"}` : "Set up Parakeet"}
                          </TextAction>
                          <span style={{ color: COLORS.textTertiary }}> · one-time, engine + model</span>
                        </div>
                      )}
                      {pkSelected && engineError && pk?.engine?.error && (
                        <div style={{
                          fontSize: 10.5, color: COLORS.red, padding: "0 2px",
                          lineHeight: 1.5, wordBreak: "break-word",
                        }}>
                          {pk.engine.error}
                        </div>
                      )}
                      {downloading && (
                        <div style={{ height: 3, borderRadius: 2, background: COLORS.border, overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${progress}%`, background: COLORS.text }} />
                        </div>
                      )}
                      {(() => {
                        const nem = (pk?.models || []).find((m) => m.id === "nemotron");
                        if (!nem) return null;
                        const nemSel = localSttModel === "nemotron";
                        const nemPct = Math.round((nem.progress || 0) * 100);
                        return (
                          <>
                            {modelRow(
                              nemSel,
                              "Nemotron 3.5 ASR",
                              nem.downloading
                                ? `${nem.languageLabel} · ${fmtGb(nem.received) || "0.0 GB"} of ${fmtGb(nem.total) || nem.sizeLabel}`
                                : `${nem.languageLabel} · ${nem.sizeLabel}`,
                              nem.downloading || engineInstalling ? COLORS.textSecondary : engineError ? COLORS.red : COLORS.textTertiary,
                              engineError ? "Engine error"
                                : nem.downloading ? `Downloading… ${nemPct}%`
                                : engineInstalling ? "Installing engine… 5–15 min"
                                : !engineReady ? "Engine not installed"
                                : nem.downloaded ? (pk?.server?.running && pk?.active === "nemotron" ? "Ready · streaming" : "Ready")
                                : "Not downloaded",
                              () => setLocalSttModel("nemotron"),
                              null,
                            )}
                            {nemSel && !(engineReady && nem.downloaded) && !nem.downloading && !engineInstalling && (
                              <div style={{ fontSize: 11, color: COLORS.textSecondary, padding: "0 2px" }}>
                                <TextAction onClick={() => startParakeetSetup("nemotron")}>
                                  {engineError ? "Try again" : engineReady ? `Download ${nem.sizeLabel}` : "Set up Nemotron"}
                                </TextAction>
                                <span style={{ color: COLORS.textTertiary }}> · one-time, engine + model</span>
                              </div>
                            )}
                            {nem.downloading && (
                              <div style={{ height: 3, borderRadius: 2, background: COLORS.border, overflow: "hidden" }}>
                                <div style={{ height: "100%", width: `${nemPct}%`, background: COLORS.text }} />
                              </div>
                            )}
                          </>
                        );
                      })()}
                      {["qwen3"].map((routeId) => {
                        const entry = (pk?.models || []).find((m) => m.id === routeId);
                        if (!entry) return null;
                        const selected = localSttModel === routeId;
                        const pct = Math.round((entry.progress || 0) * 100);
                        const desc = "Hindi, Hinglish and 30 languages · works on Mac, Windows and Linux";
                        const status = engineError ? "Engine error"
                          : entry.downloading ? `Downloading… ${pct}%`
                          : engineInstalling ? "Installing engine…"
                          : !engineReady ? "Engine not installed"
                          : entry.downloaded ? (pk?.server?.running && pk?.active === routeId ? "Ready · streaming" : "Ready")
                          : `Not downloaded · ${entry.sizeLabel}`;
                        return (
                          <div key={routeId} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            {modelRow(
                              selected,
                              entry.title,
                              desc,
                              entry.downloading || engineInstalling ? COLORS.textSecondary : engineError ? COLORS.red : COLORS.textTertiary,
                              status,
                              () => setLocalSttModel(routeId),
                              null,
                            )}
                            {selected && !(engineReady && entry.downloaded) && !entry.downloading && !engineInstalling && (
                              <div style={{ fontSize: 11, color: COLORS.textSecondary, padding: "0 2px" }}>
                                <TextAction onClick={() => startParakeetSetup(routeId)}>
                                  {engineError ? "Try again" : engineReady ? `Download ${entry.sizeLabel}` : "Set up"}
                                </TextAction>
                                <span style={{ color: COLORS.textTertiary }}> · one-time</span>
                              </div>
                            )}
                            {entry.downloading && (
                              <div style={{ height: 3, borderRadius: 2, background: COLORS.border, overflow: "hidden" }}>
                                <div style={{ height: "100%", width: `${pct}%`, background: COLORS.text }} />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </>
                  );
                })()}
              </div>
            </Row>
          )}
        </Group>

        <Group id="accuracy" hidden={section !== "transcription"} label="Accuracy & language" sub="Trade compute for precision, and pin the language the engine and notes should use for each model.">
          <Row title="Accuracy vs speed" sub={accuracyNote(transcription.accuracy)} stack>
            <div style={{ width: "100%", marginTop: 6 }}>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={transcription.accuracy}
                onChange={(e) => setTranscription({ ...transcription, accuracy: Number(e.target.value) })}
                onPointerUp={() => saveTranscription(transcription)}
                onKeyUp={() => saveTranscription(transcription)}
                aria-label="Transcription accuracy"
                style={{ width: "100%", accentColor: COLORS.text, cursor: "pointer" }}
              />
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10.5, color: COLORS.textTertiary, marginTop: 5 }}>
                <span>Fastest</span>
                <span style={{ fontVariantNumeric: "tabular-nums", color: COLORS.textSecondary }}>{transcription.accuracy}%</span>
                <span>Most accurate</span>
              </div>
            </div>
          </Row>
          <Row
            title="Transcript language"
            sub={transcription.englishOutput
              ? "Everything you say is written in English, whichever language you speak. Hindi uses the offline translator when the Hindi pack is installed."
              : "The transcript keeps the language you actually spoke."}
          >
            <Seg
              value={transcription.englishOutput ? "english" : "source"}
              onChange={(value) => saveTranscription({ ...transcription, englishOutput: value === "english" })}
              options={[{ value: "english", label: "English" }, { value: "source", label: "Original" }]}
            />
          </Row>
          {STT_MODELS.map((model, index) => {
            const value = transcription.languageByModel[model.id] || "auto";
            return (
              <Row
                key={model.id}
                title={`${model.label} language`}
                sub={value === "auto"
                  ? "Detects the spoken language itself and follows you when you switch mid-recording."
                                      : model.id === "parakeet"
                      ? `Notes are written in ${value}. Parakeet always auto-detects the audio.`
                      : `Engine and notes pinned to ${value}. Pick Auto detect to follow language changes.`}
                last={index === STT_MODELS.length - 1}
                stack
              >
                <select
                  value={value}
                  onChange={(e) => saveTranscription({
                    ...transcription,
                    languageByModel: { ...transcription.languageByModel, [model.id]: e.target.value },
                  })}
                  aria-label={`${model.label} language`}
                  style={{
                    marginTop: 6, width: "100%", maxWidth: 320, height: 32,
                    border: `1px solid ${COLORS.borderStrong}`, borderRadius: 7,
                    background: COLORS.surface2, color: COLORS.text,
                    fontSize: 12, fontFamily: FONT, outline: "none",
                    padding: "0 9px", cursor: "pointer",
                  }}
                >
                  <option value="auto">Auto detect</option>
                  {STT_LANGUAGES[model.id].map((language) => (
                    <option key={language} value={language}>{language}</option>
                  ))}
                </select>
              </Row>
            );
          })}
        </Group>

        {/* Hindi pack: the smallest set that makes Hindi work offline on every OS. */}
        <Group id="hindi-pack" hidden={section !== "transcription"} label="Hindi & translation">
          {(() => {
            const pack = parakeetStatus?.hindiPack;
            const ready = !!pack?.ready;
            const downloading = !!pack?.downloading;
            const pct = Math.round((pack?.progress || 0) * 100);
            return (
              <Row
                title="Hindi pack"
                sub={`Qwen3-ASR transcription and NLLB offline Hindi <-> English translation. ${pack?.sizeLabel || "~1.5 GB"}, one download, works on Mac, Windows and Linux.`}
                stack={downloading}
              >
                {downloading ? (
                  <div style={{ width: "100%", marginTop: 8 }}>
                    <div style={{ height: 4, borderRadius: 2, background: COLORS.border, overflow: "hidden" }}>
                      <div style={{ height: "100%", width: `${pct}%`, background: COLORS.text }} />
                    </div>
                    <div style={{ fontSize: 10.5, color: COLORS.textTertiary, marginTop: 5 }}>Downloading… {pct}%</div>
                  </div>
                ) : ready ? (
                  <span style={{ fontSize: 11, fontWeight: 600, color: COLORS.textTertiary }}>Ready</span>
                ) : (
                  <button
                    onClick={() => { if (window.electronAPI?.parakeetAPI?.setupHindiPack) startHindiPackSetup(); }}
                    style={{ border: `1px solid ${COLORS.borderStrong}`, background: COLORS.surface, color: COLORS.text, fontSize: 11, fontWeight: 600, borderRadius: 7, padding: "5px 12px", cursor: "pointer", fontFamily: FONT, flexShrink: 0 }}
                  >
                    Download Hindi pack
                  </button>
                )}
              </Row>
            );
          })()}
        </Group>

        {/* ===== 2 · AI notes ===== */}
        <Group id="ai-notes" hidden={section !== "notes"} label="AI Notes">
          <Row title="Provider" sub={aiProvider === "cloud" ? "Cloud notes with your OpenRouter API key" : "Runs entirely inside Ovio, with no service or API key"}>
            <Seg value={aiProvider} onChange={setAiProvider} options={[{ value: "cloud", label: "Cloud" }, { value: "localOnly", label: "On this device" }]} />
          </Row>
          {aiProvider === "cloud" && (
            <Row
              title="Cloud model"
              sub="Auto uses the strongest free model chain (Nemotron 3 Ultra 550B → GLM 5.3 → Gemma 4 31B), or pick a flagship model directly."
              stack
              last
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%", marginTop: 6 }}>
                <select
                  value={isPresetCloudModel ? activeCloudModel : "custom"}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "custom") {
                      saveCloudModel(customModelDraft || "anthropic/claude-sonnet-5");
                    } else {
                      saveCloudModel(val);
                    }
                  }}
                  aria-label="OpenRouter cloud model"
                  style={{
                    width: "100%", height: 34,
                    border: `1px solid ${COLORS.borderStrong}`, borderRadius: "var(--ovio-radius-chip, 7px)",
                    background: COLORS.surface2, color: COLORS.text,
                    fontSize: 12.5, fontFamily: FONT, outline: "none",
                    padding: "0 10px", cursor: "pointer",
                  }}
                >
                  {OPENROUTER_MODEL_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}{opt.hint ? ` — ${opt.hint}` : ""}
                    </option>
                  ))}
                  <option value="custom">Custom OpenRouter model ID…</option>
                </select>
                {!isPresetCloudModel && (
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      value={customModelDraft}
                      onChange={(e) => setCustomModelDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter" && customModelDraft.trim()) saveCloudModel(customModelDraft.trim()); }}
                      placeholder="provider/model-id"
                      aria-label="Custom OpenRouter model ID"
                      style={{
                        flex: 1, height: 32, border: `1px solid ${COLORS.borderStrong}`,
                        borderRadius: "var(--ovio-radius-chip, 7px)", background: COLORS.surface2,
                        color: COLORS.text, fontSize: 12, fontFamily: "ui-monospace, SFMono-Regular, monospace",
                        padding: "0 10px", outline: "none",
                      }}
                    />
                    <button
                      onClick={() => customModelDraft.trim() && saveCloudModel(customModelDraft.trim())}
                      style={{
                        border: `1px solid ${COLORS.borderStrong}`, background: COLORS.surface,
                        color: COLORS.text, fontSize: 11.5, fontWeight: 600,
                        borderRadius: "var(--ovio-radius-chip, 7px)", padding: "0 12px", cursor: "pointer", fontFamily: FONT,
                      }}
                    >
                      Use
                    </button>
                  </div>
                )}
              </div>
            </Row>
          )}
          {aiProvider === "localOnly" && localLlmStates.map((model, index) => {
            const selected = localLlmModel === model.id;
            const pct = Math.round((model.progress || 0) * 100);
            const metaLine = [model.tier, model.description, model.sizeLabel].filter(Boolean).join(" · ");
            return (
              <Row key={model.id} title={model.title} sub={metaLine} last={index === localLlmStates.length - 1} onClick={model.downloaded ? () => setLocalLlmModel(model.id) : undefined} stack={model.downloading}>
                {model.downloading ? <div style={{ width: "100%", height: 4, borderRadius: 2, background: COLORS.border, overflow: "hidden", marginTop: 8 }}><div style={{ height: "100%", width: `${pct}%`, background: COLORS.text }} /></div> : model.downloaded ? <span style={{ fontSize: 11, fontWeight: 600, color: selected ? COLORS.text : COLORS.textTertiary }}>{selected ? "Active" : "Ready"}</span> : <button onClick={(event) => { event.stopPropagation(); downloadLocalLlm(model.id); }} style={{ border: `1px solid ${COLORS.borderStrong}`, background: COLORS.surface, color: COLORS.text, fontSize: 11, fontWeight: 600, borderRadius: "var(--ovio-radius-chip, 7px)", padding: "4px 11px", cursor: "pointer", fontFamily: FONT }}>Download</button>}
              </Row>
            );
          })}
        </Group>

        {/* ===== 3 · API key ===== */}
        <Group id="api-key" hidden={section !== "notes"} label="OpenRouter API Key">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 18px 6px" }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary }}>OpenRouter</div>
            <button onClick={() => setShowAddOr((s) => !s)} style={{ display: "flex", alignItems: "center", gap: 4, border: "none", background: "transparent", color: COLORS.textSecondary, fontSize: 12, cursor: "pointer", fontFamily: FONT }}>
              <Plus size={13} /> Add
            </button>
          </div>
          {showAddOr && (
            <div style={{ display: "flex", gap: 6, marginBottom: 8, padding: "0 18px 12px" }}>
              <input autoFocus value={newOr} onChange={(e) => setNewOr(e.target.value)}
                placeholder="sk-or-v1-..."
                style={{ flex: 1, border: `1px solid ${COLORS.borderStrong}`, outline: "none", fontSize: 12, fontFamily: FONT, color: COLORS.text, background: COLORS.surface2, borderRadius: 6, padding: "6px 8px" }} />
              <button onClick={addOr} style={{ border: `1px solid ${COLORS.borderStrong}`, background: COLORS.surface2, color: COLORS.text, fontSize: 11, fontWeight: 600, borderRadius: 6, padding: "6px 10px", cursor: "pointer", fontFamily: FONT }}>Add</button>
            </div>
          )}
          {openrouterKeys.map((k, i) => (
            <KeyRow key={k.id} entry={k} provider="openrouter" onUpdate={(e) => updateKey("openrouter", e)} onRemove={(id) => removeKey("openrouter", id)} onToggle={(id) => toggleKey("openrouter", id)} last={i === openrouterKeys.length - 1} />
          ))}
          {!loadingKeys && openrouterKeys.length === 0 && (
            <div style={{ fontSize: 11.5, color: COLORS.textTertiary, padding: "2px 18px 14px" }}>Add your own key to use cloud AI notes. It is encrypted on this device and never hardcoded in Ovio.</div>
          )}
        </Group>

        {/* Legal popup — one modal for Terms, Conditions & everything, with
            the Snippetz Labs attribution on top. Click outside or the X to
            close; click the button again to re-open.
            Portaled to document.body: inside this Settings container the
            entrance animation leaves a transform behind, which would re-anchor
            `position: fixed` to the container instead of the viewport and
            squeeze the popup into half the window. */}
        {legalOpen && createPortal(
          <div onClick={() => setLegalOpen(false)}
            style={{ position: "fixed", inset: 0, zIndex: 900, background: "rgba(34,30,23,0.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
            <div onClick={(e) => e.stopPropagation()}
              style={{
                width: 560, maxWidth: "94%", maxHeight: "82vh", overflowY: "auto",
                background: COLORS.surface, borderRadius: 16, boxShadow: "0 24px 70px rgba(0,0,0,0.35)",
                padding: "22px 24px", fontFamily: FONT,
              }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                <div style={{ fontSize: 14.5, fontWeight: 800, color: COLORS.text, letterSpacing: -0.2 }}>
                  Built by the team at Snippetz Labs
                </div>
                <button onClick={() => setLegalOpen(false)}
                  style={{ border: "none", background: "transparent", color: COLORS.textTertiary, cursor: "pointer", padding: 4 }}>
                  <X size={16} />
                </button>
              </div>
              <div style={{ fontSize: 11, color: COLORS.textTertiary, marginBottom: 14 }}>Ovio Terms of Service & Conditions</div>
              <div style={{ fontSize: 12, color: COLORS.textSecondary, lineHeight: 1.75 }}>
                <p><strong style={{ color: COLORS.text }}>1. Acceptance.</strong> By using Ovio you agree to these terms. If you don't agree, don't use the app.</p>
                <p><strong style={{ color: COLORS.text }}>2. What Ovio does.</strong> Ovio records audio you choose to record, transcribes it (locally or via your configured cloud provider), and generates AI notes. You are responsible for what you record and for complying with the laws and consent rules that apply to recording conversations in your jurisdiction.</p>
                <p><strong style={{ color: COLORS.text }}>3. Your data.</strong> Recordings, transcripts and notes live on your device, and transcription always runs on-device. Your OpenRouter API key is encrypted locally. Cloud AI notes are written by OpenRouter under its terms; Ovio’s downloaded local models keep AI notes on your device.</p>
                <p><strong style={{ color: COLORS.text }}>4. AI output.</strong> AI-generated notes and answers can contain mistakes. Verify important information; Ovio is a note-taking aid, not an authoritative record.</p>
                <p><strong style={{ color: COLORS.text }}>5. Acceptable use.</strong> Don't use Ovio to violate laws or others' rights, including recording people without legally required consent.</p>
                <p><strong style={{ color: COLORS.text }}>6. No warranty.</strong> Ovio is provided "as is" without warranties of any kind. Snippetz Labs is not liable for damages arising from use of the app, to the maximum extent permitted by law.</p>
                <p><strong style={{ color: COLORS.text }}>7. Changes.</strong> Terms may update with app releases; the current version ships with the app you're running.</p>
                <p style={{ marginTop: 10, color: COLORS.textTertiary, fontSize: 11 }}>© {new Date().getFullYear()} Snippetz Labs. All rights reserved.</p>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* ===== 4 · Data ===== */}
        <Group id="data" hidden={section !== "data"} label="Data">
          <Row title="Export everything" sub="Projects, recordings and notes as a JSON backup" onClick={onExport}>
            <Download size={14} color={COLORS.textSecondary} />
          </Row>
          <Row title="Import a backup" sub="Restore from an Ovio JSON export" onClick={onImport}>
            <Upload size={14} color={COLORS.textSecondary} />
          </Row>
          <Row
            title="Reset customization"
            sub="Layouts, colours, fonts, card styling and hidden Home elements go back to defaults. Projects and recordings are untouched."
            onClick={resetCustomization}
          >
            <span style={{ fontSize: 12, fontWeight: 500, color: resetCustomize ? COLORS.red : COLORS.textSecondary }}>
              {resetCustomize ? "Confirm reset" : "Reset"}
            </span>
          </Row>
          <Row
            title="Delete all data"
            sub="Every project, recording, note and transcript, permanently"
            onClick={() => setConfirmClearAll(true)}
            last
          >
            <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.red }}>Clear…</span>
          </Row>
        </Group>

        <ConfirmModal
          open={confirmClearAll}
          title="Delete all workspace data?"
          message="This will permanently erase every project, recording, transcript, and note stored in Ovio. This action cannot be undone."
          confirmLabel="Delete everything"
          danger
          onConfirm={() => {
            setConfirmClearAll(false);
            onClearAll?.();
          }}
          onCancel={() => setConfirmClearAll(false)}
        />

        {/* ===== 6 · Appearance ===== */}
        <div data-tour="settings-appearance">
          <Group id="appearance" hidden={section !== "appearance"} label="Appearance">
            <Row
              title="Theme"
              sub="25 skins. Every skin derives its own text, borders and accent so nothing drops below readable contrast."
              stack
            >
              <ThemeGrid value={themeMode} onPick={saveTheme} />
            </Row>
            <Row title="Animation">
              <Seg
                value={animLevel}
                onChange={saveAnimations}
                options={[
                  { value: "full", label: "Full" },
                  { value: "reduced", label: "Reduced" },
                  { value: "off", label: "Off" },
                ]}
              />
            </Row>
            <Row
              title="Take the tour again"
              sub="A short walkthrough of the dashboard, recorder and settings"
              onClick={onReplayTour}
              last
            >
              <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary }}>Replay</span>
            </Row>
          </Group>
        </div>

        {/* ===== 7 · AI Configure link ===== */}
        <Group hidden={section !== "notes"} label="AI Configure">
          <Row
            title="Skills, instructions, depth and voice"
            sub="The AI's entire personality lives in its own tab now"
            onClick={() => setSection("ai-skills")}
            last
          >
            <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary }}>Open</span>
          </Row>
        </Group>


        {/* ===== 8 · Privacy ===== */}
        <Group id="privacy" hidden={section !== "privacy"} label="Privacy">
          <Row
            title="Anonymous usage stats"
            sub="One ping at launch: a random install id, the app version and your OS. No transcripts, files, project names or account data. Off means Ovio sends nothing."
            onClick={() => saveUsageStats(!usageStats)}
            last
          >
            <div style={{
              width: 26, height: 16, borderRadius: 8, position: "relative", flexShrink: 0,
              background: usageStats ? COLORS.text : COLORS.borderStrong, transition: "background 150ms ease",
            }}>
              <div style={{ position: "absolute", top: 2, width: 12, height: 12, borderRadius: 999, background: "#fff", left: usageStats ? 12 : 2, transition: "left 150ms ease" }} />
            </div>
          </Row>
        </Group>

        {/* ===== 9 · Legal ===== */}
        <Group id="legal" hidden={section !== "privacy"} label="Legal">
          <Row
            title="Terms of Service & Conditions"
            sub="Your rights, your data, acceptable use"
            onClick={() => setLegalOpen(true)}
            last
          >
            <ScrollText size={14} color={COLORS.textSecondary} />
          </Row>
        </Group>

        {/* Footnote */}
        <div style={{ fontSize: 11, color: COLORS.textTertiary, lineHeight: 1.6, padding: "0 2px" }}>
          API keys are stored encrypted on this device only and are never sent
          anywhere except to their respective providers.
        </div>
      </div>
      </div>
      )}
    </div>
  );
}
