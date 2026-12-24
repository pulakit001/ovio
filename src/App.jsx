import { useState, useCallback, useEffect, useMemo } from "react";
import Recorder from "./screens/Recorder";
import Dashboard from "./screens/Dashboard";
import Onboarding from "./screens/Onboarding";
import Settings from "./screens/Settings";

import { LocalAiSetupModal } from "./ui/LocalAiSetupModal";
import CommandPalette from "./components/CommandPalette";
import UpdatePrompt from "./components/UpdatePrompt";
import GuidedTour from "./components/GuidedTour";
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCommand,
  IconDownload,
  IconFolder,
  IconHome,
  IconInbox,
  IconMic,
  IconMoon,
  IconOverview,
  IconPlus,
  IconSearch,
  IconSun,
  IconTune,
} from "./ui/icons";
import usePersistence, { ensureLoaded, writeStore } from "./hooks/usePersistence";
import { SettingsProvider, useSettings } from "./context/SettingsContext";
import { FONT, COLORS, applyTheme, CTA, isLight, themeSwitchFx, RADIUS } from "./ui/theme";
import { IconButton } from "./ui/kit";
import ThemeMenu from "./ui/ThemeMenu";
import { cornerTokens, iconWeightValue, normalizeCustomization, orderProjects } from "./ui/customization";
import { ANIM_CSS } from "./ui/anim";

const GENERAL_PROJECT_ID = "general-folder-project";
const GENERAL_SUB_ID = "general-folder-sub";

const NAV_ITEMS = [
  { id: "dashboard", icon: IconOverview, label: "Dashboard" },
  { id: "recorder", icon: IconMic, label: "Recorder" },
  { id: "settings", icon: IconTune, label: "Settings" },
];

// Finalized colored Ovio brand mark (lime half-pill + waveform bars).
function Logomark({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4.2 8.2a3.8 3.8 0 0 0 0 7.6V8.2Z" fill="#8BFF1A" />
      <rect x="6.4" y="6.2" width="3.1" height="11.6" rx="1.55" fill={COLORS.text} />
      <rect x="11" y="3.2" width="3.1" height="17.6" rx="1.55" fill={COLORS.text} />
      <rect x="15.6" y="7.1" width="3.1" height="9.8" rx="1.55" fill={COLORS.text} />
      <rect x="20.2" y="9.1" width="3.1" height="5.8" rx="1.55" fill={COLORS.text} />
    </svg>
  );
}

const MODEL_LABELS = {
  "qwen2.5-3b": "Small · Qwen 2.5 3B",
  "qwen3-8b": "Medium · Qwen 3 8B",
  "qwen3-14b": "Large · Qwen 3 14B",
};
const STT_LABELS = { parakeet: "Parakeet TDT", qwen3: "Qwen3 ASR", nemotron: "Nemotron 3.5" };

const TOUR_STEPS = [
  {
    view: "dashboard",
    target: '[data-tour="nav"]',
    title: "Your workspace rail",
    body: "Switch between Dashboard, Recorder and Settings from the sidebar. Your projects and engine status stay within reach.",
  },
  {
    view: "dashboard",
    target: '[data-tour="record"]',
    title: "Start recording",
    body: "One click opens the recorder stage, where you can capture audio with live on-device transcription.",
  },
  {
    view: "dashboard",
    target: '[data-tour="ask"]',
    title: "Ask across every recording",
    body: "Ask in plain language and Ovio answers using transcripts, your notes and AI notes from the whole library, with citations.",
  },
  {
    view: "dashboard",
    target: '[data-tour="projects"]',
    title: "Your library",
    body: "Every recording lives in a project folder. View them as cards, a chronological timeline, or a structured table.",
  },
  {
    view: "dashboard",
    target: '[data-tour="search"]',
    title: "Search everything",
    body: "⌘K searches titles, transcripts, AI notes, projects and vault files, and jumps between views.",
  },
  {
    view: "recorder",
    target: '[data-tour="recorder-sidebar"]',
    title: "The recorder's source list",
    body: "Projects and folders sit on the left. The General Folder keeps your quick recordings together.",
  },
  {
    view: "recorder",
    target: '[data-tour="recorder-stage"]',
    title: "Pick a folder to record into",
    body: "Choose a folder from the sidebar, or make a project first. Press record and the live transcript and AI notes fill the panel.",
  },
  {
    view: "settings",
    target: '[data-tour="settings-appearance"]',
    title: "Make it yours",
    body: "Switch themes, customize every screen deeply, tune AI models and skills, and replay this tour any time.",
  },
];

function genId() {
  return Math.random().toString(36).slice(2, 10);
}

function fmtCompactDur(sec) {
  if (!sec || sec <= 0) return "0m";
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  return `${Math.max(1, m)}m`;
}

function fmtLastDate(ts) {
  if (!ts) return "No sessions yet";
  const d = new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) {
    return `Today, ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

function AppShell() {
  const { settings, loading, update, refresh } = useSettings();
  const [view, setView] = useState("dashboard");
  const {
    projects,
    setProjects,
    recordingsBySub,
    setRecordingsBySub,
    clearAll,
    exportData,
    importData,
  } = usePersistence();

  const [navProjectId, setNavProjectId] = useState(null);
  const [navSubprojectId, setNavSubprojectId] = useState(null);
  const [navRecordingId, setNavRecordingId] = useState(null);
  const [mode, setModeState] = useState(settings?.mode || "local");
  const [localSttModel, setLocalSttModelState] = useState(settings?.localSttModel || "parakeet");
  const [aiProvider, setAiProviderState] = useState(settings?.aiProvider || "cloud");
  const [openrouterModel, setOpenrouterModelState] = useState(settings?.openrouterModel || "auto");
  const [localLlmModel, setLocalLlmModelState] = useState(settings?.localLlmModel || "qwen3-8b");
  const [localAiSetupId, setLocalAiSetupId] = useState(null);
  const [importRef, setImportRef] = useState(null);
  const [recStatus, setRecStatus] = useState(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState("transcription");
  const [tourOpen, setTourOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarNewProject, setSidebarNewProject] = useState(false);
  const [sidebarNewName, setSidebarNewName] = useState("");
  const [sttStatus, setSttStatus] = useState(null);
  const [osFirstName, setOsFirstName] = useState("");

  const [welcomePreview, setWelcomePreview] = useState(() => Boolean(window.electronAPI?.startAtWelcome));
  const [onboardingExiting, setOnboardingExiting] = useState(false);
  const ONBOARDING_FADE_MS = 680;

  const openSearch = useCallback((q = "") => {
    setPaletteQuery(typeof q === "string" ? q : "");
    setPaletteOpen(true);
  }, []);

  const [vaultBySub, setVaultBySubState] = useState(null);
  useEffect(() => {
    let alive = true;
    ensureLoaded("vault").then((v) => { if (alive) setVaultBySubState(v || {}); });
    return () => { alive = false; };
  }, []);
  const setVaultBySub = useCallback((updater) => {
    setVaultBySubState((prev) => {
      const base = prev || {};
      const next = typeof updater === "function" ? updater(base) : updater;
      writeStore("vault", next);
      return next;
    });
  }, []);

  useEffect(() => {
    const api = window.electronAPI?.parakeetAPI;
    if (!api) return undefined;
    let alive = true;
    api.status?.().then((st) => { if (alive && st) setSttStatus(st); }).catch(() => {});
    const off = api.onStatus?.((st) => { if (alive && st) setSttStatus(st); });
    return () => { alive = false; off?.(); };
  }, []);

  useEffect(() => {
    if (settings?.userName) return undefined;
    let alive = true;
    window.electronAPI?.userName?.()
      .then((full) => {
        const first = String(full || "").trim().split(/\s+/)[0] || "";
        if (alive && first) setOsFirstName(first.charAt(0).toUpperCase() + first.slice(1));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [settings?.userName]);

  useEffect(() => {
    if (!settings) return;
    setModeState(settings.mode || "local");
    setLocalSttModelState(settings.localSttModel || "parakeet");
    setAiProviderState(settings.aiProvider || "cloud");
    setOpenrouterModelState(settings.openrouterModel || "auto");
    setLocalLlmModelState(settings.localLlmModel || "qwen3-8b");
  }, [settings]);

  useEffect(() => {
    const openSetup = (event) => {
      setLocalAiSetupId(event.detail?.modelId || settings?.localLlmModel || "qwen3-8b");
    };
    window.addEventListener("ovio:local-ai-required", openSetup);
    return () => window.removeEventListener("ovio:local-ai-required", openSetup);
  }, [settings?.localLlmModel]);

  const [recN, setRecN] = useState(0);
  const openRecorder = useCallback(() => {
    setRecN((n) => n + 1);
    setView("recorder");
  }, []);
  const goView = useCallback((id) => {
    if (id === "recorder") setRecN((n) => n + 1);
    setView(id);
  }, []);

  const handleTourIndex = useCallback((index) => {
    const next = TOUR_STEPS[index];
    if (!next?.view) return;
    if (next.view === "recorder") setRecN((n) => n + 1);
    setView(next.view);
  }, []);

  const finishTour = useCallback((startRecording) => {
    setTourOpen(false);
    update({ tourComplete: true });
    if (startRecording) openRecorder();
  }, [update, openRecorder]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        setView("settings");
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const fadeOutOnboarding = useCallback(
    () => new Promise((resolve) => {
      setOnboardingExiting(true);
      setTimeout(resolve, ONBOARDING_FADE_MS);
    }),
    [ONBOARDING_FADE_MS]
  );

  const handleOnboardingComplete = useCallback(async () => {
    await fadeOutOnboarding();
    await refresh();
    setWelcomePreview(false);
    setView("dashboard");
    setTourOpen(true);
    setOnboardingExiting(false);
  }, [fadeOutOnboarding, refresh]);

  const handleOnboardingSkip = useCallback(async () => {
    await fadeOutOnboarding();
    if (!settings?.onboardingComplete) {
      await window.settingsAPI?.update?.({ onboardingSkipped: true, onboardingComplete: true, mode });
      await refresh();
    }
    setWelcomePreview(false);
    setView("dashboard");
    setOnboardingExiting(false);
  }, [fadeOutOnboarding, mode, refresh, settings?.onboardingComplete]);

  const setMode = useCallback((m) => {
    setModeState(m);
    update({ mode: m });
    refresh();
  }, [update, refresh]);

  const setLocalSttModel = useCallback((m) => {
    setLocalSttModelState(m);
    update({ localSttModel: m });
  }, [update]);

  const setAiProvider = useCallback((p) => {
    setAiProviderState(p);
    update({ aiProvider: p });
  }, [update]);

  const setOpenrouterModel = useCallback((m) => {
    setOpenrouterModelState(m);
    update({ openrouterModel: m });
  }, [update]);

  const setLocalLlmModel = useCallback((m) => {
    setLocalLlmModelState(m);
    update({ localLlmModel: m });
  }, [update]);

  const setFullyLocal = useCallback(() => {
    setModeState("local");
    setAiProviderState("localOnly");
    update({ mode: "local", aiProvider: "localOnly" });
  }, [update]);

  const handleDrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) importData(file);
  };

  useMemo(() => {
    applyTheme(settings?.theme || "light");
  }, [settings?.theme]);

  const custom = useMemo(() => normalizeCustomization(settings?.customization), [settings?.customization]);
  const shellCfg = custom.shell;
  const corners = cornerTokens(shellCfg.corners);
  const iconStroke = iconWeightValue(shellCfg.iconWeight);

  // Push global customization tokens onto :root so every screen obeys immediately.
  useEffect(() => {
    const r = document.documentElement.style;
    r.setProperty("--ovio-icon-stroke", String(iconStroke));
    r.setProperty("--ovio-radius-card", `${corners.card}px`);
    r.setProperty("--ovio-radius-panel", `${corners.panel}px`);
    r.setProperty("--ovio-radius-tile", `${corners.tile}px`);
    r.setProperty("--ovio-radius-chip", `${corners.chip}px`);
    r.setProperty(
      "--ovio-shadow-card",
      shellCfg.depth === "flat"
        ? "none"
        : shellCfg.depth === "elevated"
          ? (isLight() ? "0 4px 10px rgba(16,24,20,0.06), 0 18px 36px -18px rgba(16,24,20,0.16)" : "0 1px 0 rgba(255,255,255,0.04) inset, 0 22px 44px -16px rgba(0,0,0,0.72)")
          : COLORS.cardShadow
    );
    const borderOpacity = shellCfg.borders === "quiet" ? 0.06 : shellCfg.borders === "crisp" ? 0.2 : (isLight() ? 0.1 : 0.085);
    const borderStrongOpacity = shellCfg.borders === "quiet" ? 0.13 : shellCfg.borders === "crisp" ? 0.34 : (isLight() ? 0.22 : 0.18);
    r.setProperty("--ovio-border", isLight() ? `rgba(24,33,25,${borderOpacity})` : `rgba(242,244,247,${borderOpacity})`);
    r.setProperty("--ovio-border-strong", isLight() ? `rgba(24,33,25,${borderStrongOpacity})` : `rgba(242,244,247,${borderStrongOpacity})`);
  }, [iconStroke, corners.card, corners.panel, corners.tile, corners.chip, shellCfg.depth, shellCfg.borders, settings?.theme]);

  const shellStats = useMemo(() => {
    let count = 0;
    let totalDuration = 0;
    let latestAt = 0;
    for (const recs of Object.values(recordingsBySub || {})) {
      for (const r of recs || []) {
        count += 1;
        totalDuration += r.duration || 0;
        if ((r.createdAt || 0) > latestAt) latestAt = r.createdAt || 0;
      }
    }
    return { count, totalDuration, latestAt };
  }, [recordingsBySub]);

  const sidebarProjects = useMemo(() => {
    const filtered = (projects || []).filter((p) => p && p.id !== GENERAL_PROJECT_ID);
    return orderProjects(filtered, custom.home.order).slice(0, 7).map((p) => {
      const total = (p.subprojects || []).reduce((acc, s) => acc + ((recordingsBySub?.[s.id] || []).length), 0);
      return { ...p, total };
    });
  }, [projects, custom.home.order, recordingsBySub]);

  const generalCount = (recordingsBySub?.[GENERAL_SUB_ID] || []).length;
  const userName = String(settings?.userName || "").trim() || osFirstName;

  if (loading || vaultBySub === null) {
    return (
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: COLORS.windowBg, fontFamily: FONT }}>
        <div style={{ fontSize: 13, color: COLORS.textTertiary }}>Loading workspace…</div>
      </div>
    );
  }

  const onboardingGated = !settings?.onboardingComplete && !settings?.onboardingSkipped;
  const showOnboarding = onboardingGated || onboardingExiting || welcomePreview;

  const animClass = settings?.animations === "reduced"
    ? "ovio-anim-reduced"
    : settings?.animations === "off"
      ? "ovio-anim-off"
      : "";

  const isCustomize = view === "settings" && settingsSection.startsWith("customize-");
  const hideSidebar = shellCfg.sidebarMode === "hidden" && !isCustomize;
  const isCompactRail = sidebarCollapsed || shellCfg.sidebarMode === "compact" || isCustomize;
  const railWidth = hideSidebar ? 0 : (isCompactRail ? 64 : shellCfg.sidebarWidth);
  const isMac = window.electronAPI?.platform === "darwin";
  const isWin = window.electronAPI?.platform === "win32";
  const fullTab = view === "settings";

  const sttReady = sttStatus?.engine?.state === "ready" && sttStatus?.weights?.downloaded;
  const sttBusy = sttStatus?.engine?.state === "installing" || sttStatus?.weights?.downloading;
  const sttPct = Math.round((sttStatus?.weights?.progress || 0) * 100);
  const sttLabel = STT_LABELS[localSttModel] || "Parakeet TDT";
  const sttText = !sttStatus
    ? sttLabel
    : sttReady
      ? `${sttLabel} · Ready`
      : sttStatus?.weights?.downloading
        ? `Downloading · ${sttPct}%`
        : sttStatus?.engine?.state === "installing"
          ? "Installing engine"
          : "Setup needed";

  const aiLabel = aiProvider === "localOnly"
    ? (MODEL_LABELS[localLlmModel] || "Local AI")
    : (openrouterModel && openrouterModel !== "auto" ? openrouterModel.split("/").pop().replace(/:free$/, "") : "Auto Free");

  const viewCrumb = view === "dashboard"
    ? "Dashboard"
    : view === "recorder"
      ? "Recorder"
      : isCustomize
        ? "Customize"
        : settingsSection.startsWith("ai-")
          ? "AI Configure"
          : "Settings";

  const commitSidebarProject = () => {
    const clean = sidebarNewName.trim();
    setSidebarNewName("");
    setSidebarNewProject(false);
    if (!clean) return;
    const id = genId();
    const subId = genId();
    setProjects((prev) => [...prev, { id, name: clean, subprojects: [{ id: subId, name: clean }] }]);
    setNavProjectId(id);
    setNavSubprojectId(subId);
    setNavRecordingId(null);
    openRecorder();
  };

  const sidebarBg = custom.home.colors?.sidebar || COLORS.sidebarBg;
  const headerBg = custom.home.colors?.header || COLORS.windowBg;

  return (
    <div
      onDrop={handleDrop}
      onDragOver={(e) => e.preventDefault()}
      className={animClass}
      style={{
        fontFamily: FONT,
        backgroundColor: COLORS.windowBg,
        color: COLORS.text,
        width: "100vw",
        height: "100vh",
        display: "flex",
        overflow: "hidden",
        position: "relative",
        "--ovio-icon-stroke": String(iconStroke),
      }}
    >
      <style>{`${ANIM_CSS}
@keyframes ovioSkeleton {
  0% { background-position: -160% 0; }
  100% { background-position: 260% 0; }
}
button { -webkit-tap-highlight-color: transparent; font-family: inherit; }
button:active { opacity: 0.9; }
button:focus-visible { outline: 2px solid ${COLORS.text}; outline-offset: 2px; }
.ovio-anim-reduced *, .ovio-anim-reduced *::before, .ovio-anim-reduced *::after {
  animation-iteration-count: 1 !important;
  animation-duration: 1ms !important;
  transition-duration: 100ms !important;
}
.ovio-anim-off *, .ovio-anim-off *::before, .ovio-anim-off *::after {
  animation: none !important;
  transition: none !important;
}
.ovio-anim-off button:active, .ovio-anim-off *:active { transform: none !important; }
.ovio-theme-morph *,
.ovio-theme-morph *::before,
.ovio-theme-morph *::after {
  transition: background-color 240ms ease, color 220ms ease,
    border-color 240ms ease, fill 220ms ease, stroke 220ms ease,
    box-shadow 240ms ease, outline-color 220ms ease !important;
}
@media (prefers-reduced-motion: reduce) {
  .ovio-theme-morph *, .ovio-theme-morph *::before, .ovio-theme-morph *::after {
    transition-duration: 120ms !important;
  }
}
.ovio-font-home, .ovio-font-home * { font-family: var(--ovio-font-home) !important; }
.ovio-font-record, .ovio-font-record * { font-family: var(--ovio-font-record) !important; }
.ovio-rail-scroll::-webkit-scrollbar { width: 4px; }
.ovio-rail-scroll::-webkit-scrollbar-thumb { background: var(--ovio-border); border-radius: 2px; }
`}</style>

      {/* ===== Persistent Left Navigation Rail (Monochrome Architectural) ===== */}
      {!hideSidebar && (
        <aside
          aria-label="Workspace navigation"
          style={{
            width: railWidth,
            minWidth: railWidth,
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            backgroundColor: sidebarBg,
            borderRight: `1px solid var(--ovio-border, ${COLORS.border})`,
            transition: "width 200ms cubic-bezier(.22,1,.36,1), min-width 200ms cubic-bezier(.22,1,.36,1)",
            overflow: "hidden",
            position: "relative",
            zIndex: 10,
          }}
        >
          <div
            style={{
              height: isMac ? 38 : 12,
              minHeight: isMac ? 38 : 12,
              WebkitAppRegion: "drag",
              flexShrink: 0,
            }}
          />

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: isCompactRail ? "center" : "space-between",
              padding: isCompactRail ? "2px 8px 12px" : "2px 14px 12px",
              gap: 8,
              WebkitAppRegion: "drag",
              flexShrink: 0,
            }}
          >
            <div
              onClick={() => goView("dashboard")}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                cursor: "pointer",
                WebkitAppRegion: "no-drag",
                minWidth: 0,
              }}
            >
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: `var(--ovio-radius-chip, 8px)`,
                  backgroundColor: COLORS.surface,
                  border: `1px solid var(--ovio-border, ${COLORS.border})`,
                  color: COLORS.text,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Logomark size={16} />
              </div>
              {!isCompactRail && (
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 15, fontWeight: 680, letterSpacing: "-0.025em", color: COLORS.text, lineHeight: 1.15 }}>
                    Ovio
                  </div>
                  <div style={{ fontSize: 10.5, color: COLORS.textTertiary, letterSpacing: "0.01em", whiteSpace: "nowrap" }}>
                    Offline Meeting Recorder
                  </div>
                </div>
              )}
            </div>
            {!isCustomize && shellCfg.sidebarMode !== "compact" && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                title={isCompactRail ? "Expand sidebar" : "Collapse sidebar"}
                aria-label={isCompactRail ? "Expand sidebar" : "Collapse sidebar"}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 6,
                  border: `1px solid var(--ovio-border, ${COLORS.border})`,
                  backgroundColor: COLORS.surface,
                  color: COLORS.textSecondary,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  flexShrink: 0,
                  WebkitAppRegion: "no-drag",
                }}
              >
                {isCompactRail ? <IconChevronRight size={13} /> : <IconChevronLeft size={13} />}
              </button>
            )}
          </div>

          {!isCompactRail && (
            <div style={{ padding: "2px 16px 14px", borderBottom: `1px solid var(--ovio-border, ${COLORS.border})`, flexShrink: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 620, letterSpacing: "-0.02em", color: COLORS.text, lineHeight: 1.25 }}>
                {userName ? `${userName}'s Space` : "Your Workspace"}
              </div>
              <div style={{ fontSize: 11, color: COLORS.textTertiary, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>
                {shellStats.latestAt ? `Last session: ${fmtLastDate(shellStats.latestAt)}` : "Ready to record"}
              </div>
            </div>
          )}

          <div className="ovio-rail-scroll" style={{ flex: 1, overflowY: "auto", padding: isCompactRail ? "12px 8px" : "12px 12px" }}>
            {!isCompactRail && (
              <div style={{
                fontSize: 10, fontWeight: 650, letterSpacing: "0.1em", textTransform: "uppercase",
                color: COLORS.textTertiary, padding: "0 6px 6px",
              }}>
                Overview
              </div>
            )}

            <div data-tour="nav" role="tablist" aria-label="Views" style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                const recordingLive = item.id === "recorder" && recStatus?.isRecording;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => goView(item.id)}
                    title={item.label}
                    style={{
                      position: "relative",
                      width: "100%",
                      height: 36,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: isCompactRail ? "center" : "flex-start",
                      gap: 10,
                      padding: isCompactRail ? "0" : "0 11px",
                      borderRadius: `var(--ovio-radius-chip, ${RADIUS.chip}px)`,
                      border: "none",
                      backgroundColor: active ? COLORS.surface : "transparent",
                      boxShadow: active ? `inset 0 0 0 1px var(--ovio-border, ${COLORS.border})` : "none",
                      color: active ? COLORS.text : COLORS.textSecondary,
                      fontSize: 13,
                      fontWeight: active ? 640 : 500,
                      cursor: "pointer",
                      transition: "background-color 140ms ease, color 140ms ease",
                    }}
                    onMouseEnter={(e) => { if (!active) { e.currentTarget.style.backgroundColor = COLORS.surface2; e.currentTarget.style.color = COLORS.text; } }}
                    onMouseLeave={(e) => { if (!active) { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = COLORS.textSecondary; } }}
                  >
                    {active && !isCompactRail && (
                      <span
                        aria-hidden="true"
                        style={{
                          position: "absolute",
                          left: 0,
                          top: "50%",
                          transform: "translateY(-50%)",
                          width: 2.5,
                          height: 16,
                          borderRadius: 1,
                          backgroundColor: COLORS.text,
                        }}
                      />
                    )}
                    <Icon size={15} />
                    {!isCompactRail && <span style={{ flex: 1, textAlign: "left" }}>{item.label}</span>}
                    {!isCompactRail && recordingLive && (
                      <span style={{ width: 6, height: 6, borderRadius: 1, backgroundColor: COLORS.red, animation: "ovioPulse 1.4s ease-in-out infinite" }} />
                    )}
                  </button>
                );
              })}
            </div>

            {!isCompactRail && shellCfg.railProjects && (
              <div style={{ marginTop: 18 }}>
                <div style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  padding: "0 6px 6px",
                }}>
                  <span style={{
                    fontSize: 10, fontWeight: 650, letterSpacing: "0.1em", textTransform: "uppercase",
                    color: COLORS.textTertiary,
                  }}>
                    Projects
                  </span>
                  <button
                    type="button"
                    onClick={() => setSidebarNewProject(true)}
                    title="New project"
                    aria-label="New project"
                    style={{
                      width: 22, height: 22, borderRadius: 5, border: "none",
                      backgroundColor: "transparent", color: COLORS.textTertiary,
                      display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = COLORS.surface2; e.currentTarget.style.color = COLORS.text; }}
                    onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = COLORS.textTertiary; }}
                  >
                    <IconPlus size={13} />
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setNavProjectId(GENERAL_PROJECT_ID);
                      setNavSubprojectId(GENERAL_SUB_ID);
                      setNavRecordingId(null);
                      openRecorder();
                    }}
                    style={{
                      width: "100%",
                      height: 31,
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "0 8px",
                      border: "none",
                      borderRadius: 7,
                      backgroundColor: view === "recorder" && navProjectId === GENERAL_PROJECT_ID ? COLORS.surface2 : "transparent",
                      color: view === "recorder" && navProjectId === GENERAL_PROJECT_ID ? COLORS.text : COLORS.textSecondary,
                      fontSize: 12.5,
                      fontWeight: view === "recorder" && navProjectId === GENERAL_PROJECT_ID ? 600 : 500,
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = COLORS.surface2; e.currentTarget.style.color = COLORS.text; }}
                    onMouseLeave={(e) => {
                      if (!(view === "recorder" && navProjectId === GENERAL_PROJECT_ID)) e.currentTarget.style.backgroundColor = "transparent";
                    }}
                  >
                    <IconInbox size={14} />
                    <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      General Folder
                    </span>
                    {generalCount > 0 && (
                      <span style={{ fontSize: 11, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>
                        {generalCount}
                      </span>
                    )}
                  </button>

                  {sidebarProjects.map((p) => {
                    const look = custom.projects?.[p.id] || {};
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setNavProjectId(p.id);
                          setNavSubprojectId(null);
                          setNavRecordingId(null);
                          openRecorder();
                        }}
                        title={p.name}
                        style={{
                          width: "100%",
                          height: 31,
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "0 8px",
                          border: "none",
                          borderRadius: 7,
                          backgroundColor: "transparent",
                          color: COLORS.textSecondary,
                          fontSize: 12.5,
                          fontWeight: 500,
                          cursor: "pointer",
                          textAlign: "left",
                        }}
                        onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = COLORS.surface2; e.currentTarget.style.color = COLORS.text; }}
                        onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; e.currentTarget.style.color = COLORS.textSecondary; }}
                      >
                        {look.icon ? (
                          <span style={{ fontSize: 12, width: 14, textAlign: "center", flexShrink: 0, color: COLORS.textSecondary }}>{look.icon}</span>
                        ) : (
                          <IconFolder size={14} />
                        )}
                        <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {p.name}
                        </span>
                        {p.total > 0 && (
                          <span style={{ fontSize: 11, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>
                            {p.total}
                          </span>
                        )}
                      </button>
                    );
                  })}

                  {sidebarNewProject && (
                    <input
                      autoFocus
                      value={sidebarNewName}
                      onChange={(e) => setSidebarNewName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); commitSidebarProject(); }
                        if (e.key === "Escape") { setSidebarNewProject(false); setSidebarNewName(""); }
                      }}
                      onBlur={commitSidebarProject}
                      placeholder="Project name…"
                      maxLength={60}
                      style={{
                        width: "100%",
                        height: 30,
                        marginTop: 4,
                        padding: "0 9px",
                        borderRadius: 7,
                        border: `1px solid ${COLORS.borderStrong}`,
                        backgroundColor: COLORS.surface,
                        color: COLORS.text,
                        fontSize: 12,
                        outline: "none",
                      }}
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          {shellCfg.railStatus && (
            <div style={{ padding: isCompactRail ? "10px 8px 12px" : "10px 12px 14px", borderTop: `1px solid var(--ovio-border, ${COLORS.border})`, flexShrink: 0 }}>
              {isCompactRail ? (
                <button
                  type="button"
                  onClick={() => { setSettingsSection("transcription"); goView("settings"); }}
                  title={`${sttText} · ${aiLabel}`}
                  style={{
                    width: "100%",
                    height: 34,
                    borderRadius: `var(--ovio-radius-chip, 8px)`,
                    border: `1px solid var(--ovio-border, ${COLORS.border})`,
                    backgroundColor: COLORS.surface,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    color: COLORS.textSecondary,
                  }}
                >
                  <IconCommand size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setSettingsSection("transcription"); goView("settings"); }}
                  style={{
                    width: "100%",
                    textAlign: "left",
                    padding: "10px 11px",
                    borderRadius: `var(--ovio-radius-tile, 10px)`,
                    border: `1px solid var(--ovio-border, ${COLORS.border})`,
                    backgroundColor: COLORS.surface,
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: 5,
                    transition: "border-color 140ms ease",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = COLORS.borderStrong; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = COLORS.border; }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                    <span style={{ fontSize: 10, fontWeight: 650, letterSpacing: "0.08em", textTransform: "uppercase", color: COLORS.textTertiary }}>
                      Speech & AI
                    </span>
                    <span style={{
                      fontSize: 10, fontWeight: 600,
                      color: sttReady ? COLORS.textSecondary : sttBusy ? COLORS.orange : COLORS.textTertiary,
                    }}>
                      {sttReady ? "Ready" : sttBusy ? "Loading" : "Idle"}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {sttText}
                  </div>
                  <div style={{ fontSize: 11, color: COLORS.textTertiary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    Notes: {aiLabel}
                  </div>
                </button>
              )}
            </div>
          )}
        </aside>
      )}

      {/* ===== Main Column (Header Bar + Screen Content) ===== */}
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" }}>
        <header
          style={{
            position: "relative",
            height: 54,
            minHeight: 54,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
            paddingLeft: hideSidebar && isMac ? 82 : 20,
            paddingRight: isWin ? 148 : 20,
            borderBottom: `1px solid var(--ovio-border, ${COLORS.border})`,
            backgroundColor: headerBg,
            WebkitAppRegion: "drag",
            flexShrink: 0,
            zIndex: 20,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, WebkitAppRegion: "no-drag" }}>
            <button
              type="button"
              onClick={() => goView("dashboard")}
              aria-label="Go to Dashboard"
              style={{
                border: "none", backgroundColor: "transparent", padding: 0, display: "inline-flex", alignItems: "center",
                gap: 6, color: COLORS.textTertiary, fontSize: 12.5, fontWeight: 500, cursor: "pointer",
              }}
            >
              <IconHome size={14} />
              <span>Workspace</span>
            </button>
            <span style={{ color: COLORS.textTertiary, fontSize: 12 }}>/</span>
            <span style={{ fontSize: 12.5, fontWeight: 620, color: COLORS.text, whiteSpace: "nowrap" }}>
              {viewCrumb}
            </span>
          </div>

          {shellCfg.telemetry && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                fontSize: 11.5,
                color: COLORS.textTertiary,
                fontVariantNumeric: "tabular-nums",
                overflow: "hidden",
                whiteSpace: "nowrap",
              }}
            >
              <span>{shellStats.count} {shellStats.count === 1 ? "session" : "sessions"}</span>
              <span style={{ width: 1, height: 12, backgroundColor: COLORS.border }} />
              <span>{fmtCompactDur(shellStats.totalDuration)} recorded</span>
              {recStatus?.isRecording && (
                <>
                  <span style={{ width: 1, height: 12, backgroundColor: COLORS.border }} />
                  <button
                    type="button"
                    onClick={openRecorder}
                    style={{
                      WebkitAppRegion: "no-drag",
                      display: "inline-flex", alignItems: "center", gap: 6,
                      border: `1px solid var(--ovio-border-strong, ${COLORS.borderStrong})`, borderRadius: 6,
                      backgroundColor: COLORS.surface, color: COLORS.text,
                      fontSize: 11.5, fontWeight: 600, padding: "3px 9px", cursor: "pointer",
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: 1, backgroundColor: COLORS.red }} />
                    Recording
                  </button>
                </>
              )}
            </div>
          )}

          <div style={{ position: "relative", WebkitAppRegion: "no-drag", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            <button
              data-tour="search"
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Search everything (⌘K)"
              aria-label="Search everything"
              style={{
                height: 33,
                padding: "0 9px 0 10px",
                border: `1px solid var(--ovio-border, ${COLORS.border})`,
                borderRadius: `var(--ovio-radius-chip, ${RADIUS.chip}px)`,
                backgroundColor: COLORS.surface,
                color: COLORS.textSecondary,
                display: "flex",
                alignItems: "center",
                gap: 7,
                cursor: "pointer",
                fontFamily: FONT,
                fontSize: 12.5,
                fontWeight: 500,
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = COLORS.text; e.currentTarget.style.borderColor = COLORS.borderStrong; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = COLORS.textSecondary; e.currentTarget.style.borderColor = COLORS.border; }}
            >
              <IconSearch size={14} />
              <span>Search</span>
              <span style={{
                fontSize: 10, color: COLORS.textTertiary,
                backgroundColor: COLORS.surfaceWell,
                border: `1px solid var(--ovio-border, ${COLORS.border})`,
                borderRadius: 4, padding: "1px 5px",
                fontVariantNumeric: "tabular-nums",
              }}>
                {isMac ? "⌘K" : "Ctrl K"}
              </span>
            </button>

            <IconButton
              title="Choose a theme & font"
              ariaLabel="Choose a theme & font"
              size={33}
              active={themeMenuOpen}
              onClick={() => setThemeMenuOpen((open) => !open)}
              style={{ backgroundColor: COLORS.surface, border: `1px solid ${themeMenuOpen ? COLORS.borderStrong : COLORS.border}` }}
            >
              {isLight() ? <IconSun size={15} /> : <IconMoon size={15} />}
            </IconButton>

            <ThemeMenu
              open={themeMenuOpen}
              current={settings?.theme || "light"}
              onClose={() => setThemeMenuOpen(false)}
              onPick={(id, event) => {
                themeSwitchFx(id, event);
                update({ theme: id }).catch(() => {});
                setThemeMenuOpen(false);
              }}
            />
          </div>
        </header>

        {view === "settings" && (
          <Settings
            onNavigate={(tab) => setView(tab)}
            projects={projects}
            section={settingsSection}
            onSectionChange={setSettingsSection}
            mode={mode}
            setMode={setMode}
            localSttModel={localSttModel}
            setLocalSttModel={setLocalSttModel}
            aiProvider={aiProvider}
            setAiProvider={setAiProvider}
            openrouterModel={openrouterModel}
            setOpenrouterModel={setOpenrouterModel}
            localLlmModel={localLlmModel}
            setLocalLlmModel={setLocalLlmModel}
            setFullyLocal={setFullyLocal}
            onExport={exportData}
            onImport={() => {
              const input = importRef || document.createElement("input");
              if (!importRef) setImportRef(input);
              input.type = "file";
              input.accept = ".json";
              input.onchange = (e) => { const f = e.target.files?.[0]; if (f) importData(f); };
              input.click();
            }}
            onClearAll={clearAll}
            onKeysChanged={refresh}
            onReplayTour={() => setTourOpen(true)}
          />
        )}

        <div style={{
          flex: fullTab ? "0 0 0%" : 1,
          display: fullTab ? "none" : "flex",
          minHeight: 0,
          overflow: "hidden",
          position: "relative",
          zIndex: 1,
        }}>
          {view === "dashboard" && (
            <div style={{ flex: 1, display: "flex", minWidth: 0, animation: "ovioViewIn 320ms cubic-bezier(.22,1,.36,1) both" }}>
              <Dashboard
                projects={projects}
                recordingsBySub={recordingsBySub}
                vaultBySub={vaultBySub}
                onClearAll={clearAll}
                onOpenRecorder={openRecorder}
                onOpenSearch={openSearch}
                onRenameProject={(pid, name) => {
                  setProjects((prev) => prev.map((p) => (p.id === pid ? { ...p, name } : p)));
                }}
                onCreateProject={(name) => {
                  const clean = String(name || "").trim();
                  if (!clean) return;
                  const id = genId();
                  setProjects((prev) => [...prev, { id, name: clean, subprojects: [{ id: genId(), name: clean }] }]);
                }}
                onStyleProject={(pid, patch) => {
                  const current = settings?.customization || {};
                  const projectsLook = current.projects || {};
                  update({
                    customization: {
                      ...current,
                      projects: {
                        ...projectsLook,
                        [pid]: { color: "", icon: "", ...(projectsLook[pid] || {}), ...patch },
                      },
                    },
                  }).catch(() => {});
                }}
                onReorderProjects={(order) => {
                  update({
                    customization: {
                      ...(settings?.customization || {}),
                      home: { ...((settings?.customization || {}).home || {}), order },
                    },
                  }).catch(() => {});
                }}
                onSelectRecording={(pid, sid, rec) => {
                  setNavProjectId(pid);
                  setNavSubprojectId(sid);
                  setNavRecordingId(rec.id);
                  openRecorder();
                }}
                onNavigateToProject={(pid, sid) => {
                  setNavProjectId(pid);
                  setNavSubprojectId(sid);
                  setNavRecordingId(null);
                  openRecorder();
                }}
                onNavigate={(target) => {
                  if (target === "recorder") openRecorder();
                  else setView(target);
                }}
              />
            </div>
          )}
          <div
            style={{
              display: view === "recorder" ? "flex" : "none",
              flex: 1,
              minWidth: 0,
              animation: view === "recorder" ? `ovioViewSwap${recN % 2 ? "B" : "A"} 320ms cubic-bezier(.22,1,.36,1) both` : undefined,
            }}
          >
            <Recorder
              projects={projects}
              setProjects={setProjects}
              recordingsBySub={recordingsBySub}
              setRecordingsBySub={setRecordingsBySub}
              navProjectId={navProjectId}
              navSubprojectId={navSubprojectId}
              navRecordingId={navRecordingId}
              clearNavRecording={() => setNavRecordingId(null)}
              onNavigateToDashboard={() => setView("dashboard")}
              onRecordingStatus={setRecStatus}
              vaultBySub={vaultBySub}
              setVaultBySub={setVaultBySub}
            />
          </div>
        </div>
      </div>

      {view === "dashboard" && recStatus?.isRecording && (
        <FloatingRecBar status={recStatus} onBack={openRecorder} />
      )}

      <UpdatePrompt />
      <CommandPalette
        open={paletteOpen}
        initialQuery={paletteQuery}
        onClose={() => { setPaletteOpen(false); setPaletteQuery(""); }}
        projects={projects}
        recordingsBySub={recordingsBySub}
        vaultBySub={vaultBySub}
        nav={{
          go: (id) => { if (id === "recorder") openRecorder(); else setView(id); },
          openRecording: (pid, sid, rid) => {
            setNavProjectId(pid);
            setNavSubprojectId(sid);
            setNavRecordingId(rid);
            openRecorder();
          },
          openProject: (pid, sid) => {
            setNavProjectId(pid);
            setNavSubprojectId(sid);
            setNavRecordingId(null);
            openRecorder();
          },
        }}
      />

      <ModelDownloadToast />
      {localAiSetupId && (
        <LocalAiSetupModal
          modelId={localAiSetupId}
          onClose={() => setLocalAiSetupId(null)}
        />
      )}

      <GuidedTour
        open={tourOpen}
        steps={TOUR_STEPS}
        onIndexChange={handleTourIndex}
        onSkip={() => finishTour(false)}
        onFinish={() => finishTour(true)}
      />

      {showOnboarding && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            display: "flex",
            backgroundColor: COLORS.windowBg,
            opacity: onboardingExiting ? 0 : 1,
            transform: onboardingExiting ? "scale(1.012)" : "scale(1)",
            transition: `opacity ${ONBOARDING_FADE_MS}ms cubic-bezier(.4,0,.2,1), transform ${ONBOARDING_FADE_MS + 160}ms cubic-bezier(.4,0,.2,1)`,
            pointerEvents: onboardingExiting ? "none" : "auto",
            willChange: "opacity, transform",
          }}
        >
          <Onboarding
            onComplete={handleOnboardingComplete}
            onSkip={handleOnboardingSkip}
            recStatus={recStatus}
          />
        </div>
      )}

      <EntranceVeil reduced={settings?.animations !== "full"} />
    </div>
  );
}

function EntranceVeil({ reduced = false }) {
  const [phase, setPhase] = useState("intro");
  useEffect(() => {
    const a = setTimeout(() => setPhase("out"), reduced ? 260 : 1380);
    const b = setTimeout(() => setPhase("gone"), reduced ? 480 : 1780);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [reduced]);
  if (phase === "gone") return null;
  const light = isLight();
  const bars = [0.4, 0.65, 1, 0.72, 0.42];
  return (
    <div
      role="status"
      aria-label="Starting Ovio"
      style={{
        position: "fixed", inset: 0, zIndex: 1400, pointerEvents: "none",
        display: "flex", alignItems: "center", justifyContent: "center",
        backgroundColor: light ? "#F4F5F2" : "#0B0D10",
        color: COLORS.text,
        opacity: phase === "out" ? 0 : 1,
        transition: "opacity 380ms cubic-bezier(.4,0,.2,1)",
      }}
    >
      <style>{`
        @keyframes ovioSplashBarIn {
          from { opacity: 0; transform: scaleY(0); }
          to { opacity: 1; transform: scaleY(var(--ovio-splash-height)); }
        }
        @keyframes ovioSplashWave {
          0%, 100% { transform: scaleY(var(--ovio-splash-height)); }
          32% { transform: scaleY(calc(var(--ovio-splash-height) * 1.3)); }
          66% { transform: scaleY(calc(var(--ovio-splash-height) * .78)); }
        }
        @keyframes ovioSplashWordOpen {
          to { max-width: 2.42em; margin-left: .32em; }
        }
        @keyframes ovioSplashLetterIn {
          to { opacity: 1; transform: translateY(0); }
        }
        .ovio-splash-lockup { display: flex; align-items: center; font-family: ${FONT}; font-size: clamp(44px, 7vw, 68px); line-height: 1; }
        .ovio-splash-mark { display: flex; align-items: center; gap: .1em; height: .72em; }
        .ovio-splash-bar { width: .125em; height: 100%; border-radius: 999px; background: ${COLORS.text}; opacity: 0; transform: scaleY(0); transform-origin: center; animation: ovioSplashBarIn 420ms cubic-bezier(.16,1,.3,1) calc(90ms + var(--ovio-splash-index) * 48ms) both, ovioSplashWave 500ms ease-in-out calc(620ms + var(--ovio-splash-index) * 40ms) both; }
        .ovio-splash-bar.is-brand { width: .14em; border-radius: 999px 0 0 999px; background: #8BFF1A; }
        .ovio-splash-word { display: flex; overflow: hidden; max-width: 0; margin-left: 0; padding: .08em 0; animation: ovioSplashWordOpen 500ms cubic-bezier(.16,1,.3,1) 700ms forwards; }
        .ovio-splash-letter { display: inline-block; color: ${COLORS.text}; font-size: 1em; font-weight: 720; letter-spacing: -.055em; opacity: 0; transform: translateY(58%); animation: ovioSplashLetterIn 440ms cubic-bezier(.16,1,.3,1) calc(720ms + var(--ovio-splash-index) * 48ms) forwards; }
        @media (prefers-reduced-motion: reduce) {
          .ovio-splash-bar { animation: none; opacity: 1; transform: scaleY(var(--ovio-splash-height)); }
          .ovio-splash-word { animation: none; max-width: 2.42em; margin-left: .32em; }
          .ovio-splash-letter { animation: none; opacity: 1; transform: none; }
        }
      `}</style>
      <div className="ovio-splash-lockup" aria-hidden="true">
        <div className="ovio-splash-mark">
          {bars.map((height, index) => (
            <span
              key={height}
              className={`ovio-splash-bar${index === 0 ? " is-brand" : ""}`}
              style={{ "--ovio-splash-height": height, "--ovio-splash-index": index }}
            />
          ))}
        </div>
        <div className="ovio-splash-word">
          {"Ovio".split("").map((letter, index) => (
            <span key={letter} className="ovio-splash-letter" style={{ "--ovio-splash-index": index }}>{letter}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

function FloatingRecBar({ status, onBack }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const elapsedSec = Math.max(0, Math.floor((Date.now() - (status.startedAtMs || Date.now())) / 1000));
  const h = Math.floor(elapsedSec / 3600);
  const m = Math.floor((elapsedSec % 3600) / 60);
  const s = elapsedSec % 60;
  const time = h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;

  return (
    <div
      style={{
        position: "fixed", right: 20, bottom: 20, zIndex: 200,
        display: "flex", alignItems: "center", gap: 10,
        backgroundColor: COLORS.surface, color: COLORS.text,
        border: `1px solid ${COLORS.borderStrong}`,
        borderRadius: 11, padding: "9px 10px 9px 12px",
        boxShadow: COLORS.popoverShadow,
        fontFamily: FONT, maxWidth: "calc(100% - 40px)",
        animation: "ovioToastIn 220ms ease-out both",
      }}
    >
      <span style={{ width: 7, height: 7, borderRadius: 1, backgroundColor: COLORS.red, flexShrink: 0 }} />
      <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.text, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {status.label}
      </span>
      <span style={{ fontSize: 12, color: COLORS.textSecondary, fontVariantNumeric: "tabular-nums" }}>
        {time}
      </span>
      <button
        type="button"
        onClick={onBack}
        style={{
          border: "none", borderRadius: 7, padding: "6px 10px", cursor: "pointer",
          backgroundColor: CTA.bg, color: CTA.fg, fontFamily: FONT, fontSize: 12, fontWeight: 600,
          flexShrink: 0,
        }}
      >
        Open recorder
      </button>
    </div>
  );
}

function ModelDownloadToast() {
  const [dl, setDl] = useState(null);
  const [done, setDone] = useState(null);

  useEffect(() => {
    if (!window.electronAPI?.localLlm?.onDownloadProgress) return;
    const off = window.electronAPI.localLlm.onDownloadProgress(({ id, progress }) => {
      if (progress >= 1) {
        setDl(null);
        setDone({ id });
        setTimeout(() => setDone(null), 6000);
      } else {
        setDone(null);
        setDl({ id, progress });
      }
    });
    return off;
  }, []);

  if (!dl && !done) return null;
  const label = MODEL_LABELS[done?.id || dl?.id] || "local AI model";

  return (
    <div style={{
      position: "fixed", right: 20, bottom: 20, zIndex: 300,
      backgroundColor: COLORS.surface, color: COLORS.text, borderRadius: 11,
      border: `1px solid ${COLORS.borderStrong}`,
      padding: "12px 14px", minWidth: 260, maxWidth: 320,
      boxShadow: COLORS.popoverShadow, fontFamily: FONT,
      display: "flex", alignItems: "center", gap: 12,
      animation: "ovioToastIn 220ms ease-out both",
    }}>
      <div style={{
        width: 32, height: 32, borderRadius: 7, flexShrink: 0,
        backgroundColor: COLORS.surface2, border: `1px solid ${COLORS.border}`,
        color: COLORS.text, display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        {done ? <IconCheck size={15} /> : <IconDownload size={15} />}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 600 }}>
          {done ? `${label} downloaded` : `Downloading ${label}…`}
        </div>
        {dl ? (
          <>
            <div style={{ height: 3, borderRadius: 1, backgroundColor: COLORS.border, marginTop: 6, overflow: "hidden" }}>
              <div style={{
                height: "100%", width: `${Math.round(dl.progress * 100)}%`,
                backgroundColor: COLORS.text, borderRadius: 1,
              }} />
            </div>
            <div style={{ fontSize: 10.5, color: COLORS.textTertiary, marginTop: 4 }}>
              {Math.round(dl.progress * 100)}% · runs in the background
            </div>
          </>
        ) : (
          <div style={{ fontSize: 10.5, color: COLORS.textTertiary, marginTop: 3 }}>
            Local AI notes ready to use.
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <AppShell />
    </SettingsProvider>
  );
}
