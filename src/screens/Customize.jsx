import { useEffect, useMemo, useRef, useState } from "react";
import {
  IconArrowDown as ArrowDown,
  IconArrowLeft as ArrowLeft,
  IconArrowUp as ArrowUp,
  IconCheck as Check,
  IconDownload as Download,
  IconGrid as LayoutGrid,
  IconHome as Home,
  IconMic as Mic,
  IconPalette as Palette,
  IconReset as RotateCcw,
  IconUpload as Upload,
} from "../ui/icons";
import { COLORS, CTA, FONT, TYPE, themeSwitchFx } from "../ui/theme";
import { useSettings } from "../context/SettingsContext";
import { ThemeGrid } from "../ui/themePicker";
import Dashboard from "./Dashboard";
import {
  BORDER_PRESETS,
  CORNER_PRESETS,
  DEFAULT_CUSTOMIZATION,
  DENSITY_PRESETS,
  DEPTH_PRESETS,
  FONTS,
  HOME_CARD_STYLES,
  HOME_COLOR_TARGETS,
  HOME_ELEMENTS,
  HOME_GRID_GAPS,
  HOME_LAYOUTS,
  HOME_VIEW_MODES,
  ICON_WEIGHTS,
  PROJECT_ICONS,
  RECORDER_LAYOUTS,
  REC_COLOR_TARGETS,
  REC_ELEMENTS,
  REC_STAGE_FRAMES,
  REC_TIMER_SIZES,
  REC_TIMER_WEIGHTS,
  REC_WAVE_STYLES,
  SHELL_ELEMENTS,
  SIDEBAR_MODES,
  cornerTokens,
  densityTokens,
  fontStack,
  homeLayout,
  iconWeightValue,
  inkOn,
  normalizeCustomization,
  orderProjects,
  recorderLayout,
  timerSizeValue,
  timerWeightValue,
  withAlpha,
} from "../ui/customization";

const CSS = `
.ovio-custom-rail-item {
  appearance: none;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  border: none;
  border-radius: var(--ovio-radius-chip, 8px);
  padding: 8px 10px;
  background: transparent;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 550;
  text-align: left;
  cursor: pointer;
  position: relative;
  transition: background 150ms ease, color 150ms ease;
}
.ovio-custom-rail-item:hover { background: var(--ovio-surface2); }
.ovio-custom-scroll { overflow-y: auto; overflow-x: hidden; }
.ovio-custom-scroll::-webkit-scrollbar { width: 7px; }
.ovio-custom-scroll::-webkit-scrollbar-thumb { background: var(--ovio-border-strong); border-radius: 4px; }
.ovio-custom-input:focus { border-color: var(--ovio-text) !important; }
.ovio-custom-select {
  width: 100%;
  height: 32px;
  padding: 0 9px;
  border: 1px solid var(--ovio-border-strong);
  border-radius: var(--ovio-radius-chip, 7px);
  background: var(--ovio-surface2);
  color: var(--ovio-text);
  font-family: inherit;
  font-size: 12px;
  outline: none;
  cursor: pointer;
}
.ovio-custom-range {
  width: 100%;
  cursor: pointer;
  accent-color: var(--ovio-text);
}
@media (max-width: 1180px) {
  .ovio-custom-left { width: 248px !important; min-width: 248px !important; }
  .ovio-custom-right { width: 264px !important; min-width: 264px !important; }
}
`;

const SECTIONS = [
  { id: "shell", label: "Shell & style", icon: LayoutGrid },
  { id: "home", label: "Home screen", icon: Home },
  { id: "record", label: "Record screen", icon: Mic },
  { id: "theme", label: "Theme", icon: Palette },
];

const SWATCH_NEUTRAL = [
  "", "#121417", "#1F242B", "#343A44", "#5A6270",
  "#8C939E", "#C5CBD4", "#E6E9EE", "#F4F6F8", "#FFFFFF",
];

function Switch({ on, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      style={{
        width: 34, height: 20, borderRadius: 5, flexShrink: 0,
        border: `1px solid ${on ? COLORS.text : COLORS.borderStrong}`,
        background: on ? COLORS.text : COLORS.surface2,
        cursor: "pointer", position: "relative",
        transition: "background 180ms ease, border-color 180ms ease",
      }}
    >
      <span style={{
        position: "absolute", top: 2, left: on ? 16 : 2,
        width: 14, height: 14, borderRadius: 3,
        background: on ? COLORS.windowBg : COLORS.textSecondary,
        transition: "left 180ms cubic-bezier(.16,1,.3,1), background 180ms ease",
      }} />
    </button>
  );
}

function SegBar({ value, onChange, options, ariaLabel }) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
        gap: 3, padding: 3,
        borderRadius: "var(--ovio-radius-chip, 7px)",
        background: COLORS.surfaceWell,
        border: `1px solid ${COLORS.border}`,
      }}
    >
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.id)}
            style={{
              border: active ? `1px solid ${COLORS.borderStrong}` : "1px solid transparent",
              background: active ? COLORS.surface : "transparent",
              color: active ? COLORS.text : COLORS.textTertiary,
              borderRadius: 5, padding: "5px 4px",
              fontSize: 11, fontWeight: active ? 620 : 500,
              fontFamily: FONT, cursor: "pointer",
              whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
              transition: "background 150ms ease, color 150ms ease, border-color 150ms ease",
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

function SideGroup({ label, sub, action, children }) {
  return (
    <section style={{ marginBottom: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8, margin: "0 2px 7px" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{
            fontSize: TYPE.eyebrow, fontWeight: 650, letterSpacing: "0.12em",
            textTransform: "uppercase", color: COLORS.textTertiary,
          }}>{label}</div>
          {sub && <div style={{ fontSize: 10.5, color: COLORS.textTertiary, marginTop: 2, lineHeight: 1.4 }}>{sub}</div>}
        </div>
        {action}
      </div>
      <div style={{
        border: `1px solid ${COLORS.border}`,
        borderRadius: "var(--ovio-radius-panel, 10px)",
        backgroundColor: COLORS.surface,
        backgroundImage: COLORS.cardSheen,
        boxShadow: COLORS.cardShadow,
        overflow: "hidden",
      }}>{children}</div>
    </section>
  );
}

function Row({ title, sub, children, stack, last }) {
  return (
    <div style={{
      display: "flex", flexDirection: stack ? "column" : "row",
      alignItems: stack ? "stretch" : "center", gap: stack ? 7 : 10,
      padding: "9px 11px",
      borderBottom: last ? "none" : `1px solid ${COLORS.border}`,
    }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 560, color: COLORS.text }}>{title}</div>
        {sub && <div style={{ fontSize: 10.5, color: COLORS.textTertiary, marginTop: 2, lineHeight: 1.38 }}>{sub}</div>}
      </div>
      {children}
    </div>
  );
}

function ColorRow({ label, hint, value, onChange, last }) {
  return (
    <div style={{
      display: "flex", flexDirection: "column", gap: 6,
      padding: "9px 11px",
      borderBottom: last ? "none" : `1px solid ${COLORS.border}`,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, fontWeight: 560, color: COLORS.text }}>{label}</div>
          {hint && <div style={{ fontSize: 10.5, color: COLORS.textTertiary, marginTop: 1 }}>{hint}</div>}
        </div>
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            title="Reset to theme default"
            style={{
              border: `1px solid ${COLORS.border}`, background: "transparent",
              color: COLORS.textTertiary, fontSize: 10, fontWeight: 600,
              borderRadius: 4, padding: "2px 6px", cursor: "pointer", fontFamily: FONT,
            }}
          >
            Reset
          </button>
        )}
        <label style={{
          width: 24, height: 24, borderRadius: 5, overflow: "hidden", flexShrink: 0,
          border: `1px solid ${value ? COLORS.text : COLORS.borderStrong}`,
          background: value || COLORS.surfaceWell,
          cursor: "pointer", position: "relative",
        }}>
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#808080"}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${label} colour`}
            style={{ position: "absolute", inset: -4, width: 32, height: 32, opacity: 0, cursor: "pointer" }}
          />
        </label>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        {SWATCH_NEUTRAL.map((hex) => {
          const active = value.toLowerCase() === hex.toLowerCase();
          return (
            <button
              key={hex || "default"}
              type="button"
              onClick={() => onChange(hex)}
              title={hex || "Theme default"}
              style={{
                width: 15, height: 15, borderRadius: 3, cursor: "pointer", padding: 0,
                background: hex || COLORS.surfaceWell,
                border: active ? `1.5px solid ${COLORS.text}` : `1px solid ${COLORS.borderStrong}`,
                position: "relative",
              }}
            >
              {!hex && (
                <span style={{
                  position: "absolute", inset: 0, display: "flex", alignItems: "center",
                  justifyContent: "center", fontSize: 8, color: COLORS.textTertiary,
                }}>×</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LayoutTile({ layout, active, onClick }) {
  const rec = "sidebar" in layout;
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "flex", flexDirection: "column", alignItems: "stretch", gap: 6,
        padding: 7, cursor: "pointer", textAlign: "left",
        borderRadius: "var(--ovio-radius-chip, 8px)",
        background: active ? COLORS.surfaceWell : COLORS.surface,
        border: `1px solid ${active ? COLORS.text : COLORS.border}`,
        transition: "border-color 150ms ease, background 150ms ease",
      }}
    >
      <div style={{
        height: 36, borderRadius: 4, overflow: "hidden",
        border: `1px solid ${COLORS.border}`,
        background: COLORS.windowBg,
        display: "flex",
        flexDirection: rec && layout.panel === "bottom" ? "column" : "row",
        gap: 2, padding: 2,
      }}>
        {rec ? (
          <>
            {layout.sidebar !== "none" && (
              <div style={{
                width: 10, borderRadius: 2, order: layout.sidebar === "right" ? 3 : 0,
                background: active ? COLORS.text : COLORS.borderStrong, opacity: active ? 0.65 : 0.7,
              }} />
            )}
            <div style={{
              flex: 1, borderRadius: 2, background: COLORS.surface,
              border: `1px solid ${COLORS.border}`,
              display: "flex", alignItems: layout.stage === "top" ? "flex-start" : "center",
              justifyContent: "center", paddingTop: layout.stage === "top" ? 4 : 0,
            }}>
              <div style={{ width: 9, height: 9, borderRadius: 999, background: active ? COLORS.text : COLORS.textTertiary }} />
            </div>
            {layout.panel !== "hidden" && (
              <div style={{
                width: layout.panel === "bottom" ? "100%" : 14,
                height: layout.panel === "bottom" ? 9 : "auto",
                order: layout.panel === "left" ? 1 : 2,
                borderRadius: 2, background: COLORS.surface2,
                border: `1px solid ${COLORS.border}`,
              }} />
            )}
          </>
        ) : (
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3, padding: 2 }}>
            <div style={{
              height: layout.header === "compact" ? 4 : 6,
              width: layout.header === "center" ? "44%" : "58%",
              alignSelf: layout.header === "center" ? "center" : "flex-start",
              borderRadius: 1, background: active ? COLORS.text : COLORS.textTertiary,
            }} />
            <div style={{
              flex: 1, display: "grid", gap: 2,
              gridTemplateColumns: layout.cards === "list" ? "1fr" : layout.cards === "dense" ? "repeat(3,1fr)" : "repeat(2,1fr)",
            }}>
              {Array.from({ length: layout.cards === "list" ? 2 : layout.cards === "dense" ? 6 : 4 }).map((_, i) => (
                <div key={i} style={{ borderRadius: 1.5, background: COLORS.surface2, border: `1px solid ${COLORS.border}` }} />
              ))}
            </div>
          </div>
        )}
      </div>
      <div>
        <div style={{ fontSize: 11, fontWeight: active ? 680 : 560, color: COLORS.text }}>{layout.name}</div>
        <div style={{ fontSize: 9.5, color: COLORS.textTertiary, marginTop: 1, lineHeight: 1.25 }}>{layout.desc}</div>
      </div>
    </button>
  );
}

function RecorderPreview({ custom, font }) {
  const cfg = custom.recorder;
  const layout = recorderLayout(cfg.layout);
  const c = cfg.colors || {};
  const tint = (key, fallback) => c[key] || fallback;
  const framed = cfg.stageFrame !== "open";
  const sidebarVisible = layout.sidebar !== "none";
  const panelVisible = layout.panel !== "hidden";
  const timerPx = Math.round(timerSizeValue(cfg.timerSize) * 0.72);
  const timerWt = timerWeightValue(cfg.timerWeight);
  const bars = [12, 22, 34, 18, 42, 28, 36, 16, 30, 24, 14, 26];

  return (
    <div style={{
      width: "100%", height: "100%", display: "flex", overflow: "hidden",
      fontFamily: fontStack(font), background: tint("stage", COLORS.windowBg),
    }}>
      {sidebarVisible && (
        <div style={{
          width: 170, flexShrink: 0, order: layout.sidebar === "right" ? 3 : 0,
          background: tint("sidebar", COLORS.sidebarBg),
          borderRight: layout.sidebar === "right" ? "none" : `1px solid ${COLORS.border}`,
          borderLeft: layout.sidebar === "right" ? `1px solid ${COLORS.border}` : "none",
          padding: 12, display: "flex", flexDirection: "column", gap: 6,
        }}>
          <div style={{
            padding: "8px 10px", borderRadius: "var(--ovio-radius-panel, 10px)",
            background: COLORS.surface, border: `1px solid ${COLORS.borderStrong}`,
          }}>
            <div style={{ fontSize: 11.5, fontWeight: 650, color: COLORS.text }}>General Folder</div>
            <div style={{ fontSize: 10, color: COLORS.textTertiary }}>6 recordings</div>
          </div>
          <div style={{ fontSize: 10, fontWeight: 600, color: COLORS.textTertiary, padding: "6px 6px 2px", letterSpacing: "0.06em", textTransform: "uppercase" }}>
            Projects
          </div>
          {["Product Design", "Weekly Sync", "Interviews"].map((item, idx) => (
            <div key={item} style={{
              padding: "6px 8px", borderRadius: 6, fontSize: 11.5,
              background: idx === 0 ? COLORS.surfaceWell : "transparent",
              color: idx === 0 ? COLORS.text : COLORS.textSecondary,
              fontWeight: idx === 0 ? 600 : 480,
            }}>
              {item}
            </div>
          ))}
        </div>
      )}

      <div style={{
        flex: 1, minWidth: 0, display: "flex",
        flexDirection: layout.panel === "bottom" ? "column" : layout.panel === "left" ? "row-reverse" : "row",
      }}>
        <div style={{
          flex: 1, display: "flex", flexDirection: "column", alignItems: "center",
          justifyContent: layout.stage === "top" ? "flex-start" : "center",
          padding: layout.stage === "top" ? "28px 20px 18px" : "20px",
          background: tint("stage", COLORS.windowBg),
        }}>
          <div style={{
            width: "min(340px, 100%)",
            backgroundColor: framed ? tint("stageCard", COLORS.surface) : "transparent",
            border: framed ? `1px solid ${COLORS.border}` : "none",
            borderRadius: "var(--ovio-radius-card, 16px)",
            boxShadow: framed ? COLORS.cardShadow : "none",
            padding: framed ? "24px 22px" : "12px",
            display: "flex", flexDirection: "column", alignItems: "center", gap: 18,
          }}>
            {(cfg.showStatusLine !== false || cfg.showLineCount !== false) && (
              <div style={{ width: "100%", display: "flex", justifyContent: cfg.showStatusLine !== false ? "space-between" : "flex-end", fontSize: 10.5, color: COLORS.textTertiary }}>
                {cfg.showStatusLine !== false && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: COLORS.textSecondary, fontWeight: 560 }}>
                    <span style={{ width: 6, height: 6, borderRadius: 2, background: COLORS.red }} />
                    Listening live
                  </span>
                )}
                {cfg.showLineCount !== false && <span style={{ fontVariantNumeric: "tabular-nums" }}>14 lines</span>}
              </div>
            )}

            {cfg.waveStyle !== "hidden" && (
              <div style={{ display: "flex", alignItems: "center", gap: cfg.waveStyle === "blocks" ? 5 : 3, height: 42 }}>
                {bars.map((h, i) => (
                  <div key={i} style={{
                    width: cfg.waveStyle === "blocks" ? 7 : cfg.waveStyle === "minimal" ? 1.5 : 3,
                    height: cfg.waveStyle === "blocks" ? Math.max(8, Math.round(h * 0.7)) : Math.round(h * 0.85),
                    borderRadius: 1,
                    background: tint("wave", COLORS.text),
                    opacity: i % 2 === 0 ? 0.9 : 0.5,
                  }} />
                ))}
              </div>
            )}

            <div style={{
              fontSize: timerPx, fontWeight: timerWt, letterSpacing: "-0.02em",
              lineHeight: 1, color: tint("timer", COLORS.text), fontVariantNumeric: "tabular-nums",
            }}>04:12</div>

            <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
              <div style={{
                width: 38, height: 38, borderRadius: "var(--ovio-radius-tile, 9px)",
                background: COLORS.surfaceWell, border: `1px solid ${COLORS.borderStrong}`,
              }} />
              <div style={{
                width: 56, height: 56, borderRadius: 999,
                background: tint("record", COLORS.surfaceWell),
                border: `1.5px solid ${COLORS.red}`,
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <div style={{ width: 15, height: 15, borderRadius: 2, background: COLORS.red }} />
              </div>
              {cfg.showFinishBtn !== false && (
                <div style={{
                  width: 38, height: 38, borderRadius: "var(--ovio-radius-tile, 9px)",
                  background: COLORS.surfaceWell, border: `1px solid ${COLORS.borderStrong}`,
                }} />
              )}
            </div>
          </div>
        </div>

        {panelVisible && (
          <div style={{
            width: layout.panel === "bottom" ? "100%" : Math.min(280, Math.round((cfg.panelWidth || 400) * 0.65)),
            height: layout.panel === "bottom" ? "40%" : undefined,
            borderLeft: layout.panel === "right" ? `1px solid ${COLORS.border}` : "none",
            borderRight: layout.panel === "left" ? `1px solid ${COLORS.border}` : "none",
            borderTop: layout.panel === "bottom" ? `1px solid ${COLORS.border}` : "none",
            background: tint("panel", COLORS.sidebarBg),
            display: "flex", flexDirection: "column",
          }}>
            <div style={{
              height: 36, display: "flex", alignItems: "center", gap: 14, padding: "0 12px",
              borderBottom: `1px solid ${COLORS.border}`, fontSize: 11.5,
            }}>
              <span style={{ fontWeight: 650, color: COLORS.text, borderBottom: `1.5px solid ${COLORS.text}`, height: "100%", display: "flex", alignItems: "center" }}>
                Transcript
              </span>
              <span style={{ color: COLORS.textTertiary }}>AI Notes</span>
            </div>
            <div style={{ flex: 1, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
              {[
                { time: "01:08", text: "Let's finalize the monochrome icon grid and tighten the card borders." },
                { time: "02:34", text: "Paused text stays visible while the engine flushes the tail buffer." },
                { time: "03:51", text: "Upgrade default notes model to Qwen 3 8B local and Nemotron 550B cloud." },
              ].map((line) => (
                <div key={line.time}>
                  {cfg.showTimestamps !== false && (
                    <div style={{ fontSize: 9.5, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums", marginBottom: 2 }}>{line.time}</div>
                  )}
                  <div style={{ fontSize: 11.5, lineHeight: 1.45, color: tint("transcriptText", COLORS.text) }}>{line.text}</div>
                </div>
              ))}
            </div>
            {cfg.showAskBar !== false && (
              <div style={{ padding: "8px 10px", borderTop: `1px solid ${COLORS.border}` }}>
                <div style={{
                  height: 28, borderRadius: "var(--ovio-radius-chip, 6px)",
                  border: `1px solid ${COLORS.border}`, background: COLORS.surface,
                  display: "flex", alignItems: "center", padding: "0 9px",
                  fontSize: 10.5, color: COLORS.textTertiary,
                }}>
                  Ask a question about this recording…
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function Customize({
  projects = [],
  section: controlledSection,
  onSectionChange,
  onBack,
}) {
  const { settings, update } = useSettings();
  const [localSection, setLocalSection] = useState("shell");
  const section = SECTIONS.some((s) => s.id === controlledSection) ? controlledSection : localSection;
  const setSection = onSectionChange || setLocalSection;

  const custom = useMemo(() => normalizeCustomization(settings?.customization), [settings?.customization]);
  const [name, setName] = useState(settings?.userName || "");
  const [statusMsg, setStatusMsg] = useState("");
  const importRef = useRef(null);

  useEffect(() => {
    setName(settings?.userName || "");
  }, [settings?.userName]);

  const flash = (msg) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(""), 2200);
  };

  const commit = (patch) => {
    const next = normalizeCustomization({
      ...custom,
      ...patch,
      shell: { ...custom.shell, ...(patch.shell || {}) },
      home: {
        ...custom.home,
        ...(patch.home || {}),
        colors: { ...custom.home.colors, ...(patch.home?.colors || {}) },
      },
      fonts: { ...custom.fonts, ...(patch.fonts || {}) },
      projects: patch.projects ? patch.projects : custom.projects,
      recorder: {
        ...custom.recorder,
        ...(patch.recorder || {}),
        colors: { ...custom.recorder.colors, ...(patch.recorder?.colors || {}) },
      },
    });
    update({ customization: next }).catch(() => {});
  };

  const setShell = (patch) => commit({ shell: patch });
  const setHome = (patch) => commit({ home: patch });
  const setRecorder = (patch) => commit({ recorder: patch });
  const setFont = (key, value) => commit({ fonts: { [key]: value } });

  const setProjectMeta = (id, patch) => {
    const prev = custom.projects[id] || { color: "", icon: "" };
    commit({
      projects: {
        ...custom.projects,
        [id]: { ...prev, ...patch },
      },
    });
  };

  const orderedProjects = useMemo(
    () => orderProjects(projects.filter((p) => p.id !== "__general__"), custom.home.order),
    [projects, custom.home.order]
  );

  const moveProject = (id, dir) => {
    const ids = orderedProjects.map((p) => p.id);
    const from = ids.indexOf(id);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= ids.length) return;
    const next = ids.slice();
    [next[from], next[to]] = [next[to], next[from]];
    setHome({ order: next });
  };

  const resetSection = (target) => {
    if (target === "shell") commit({ shell: DEFAULT_CUSTOMIZATION.shell });
    if (target === "home") commit({ home: DEFAULT_CUSTOMIZATION.home, fonts: { ...custom.fonts, home: "system" }, projects: {} });
    if (target === "record") commit({ recorder: DEFAULT_CUSTOMIZATION.recorder, fonts: { ...custom.fonts, recorder: "system" } });
    flash(`Reset ${target} defaults`);
  };

  const exportPreset = () => {
    try {
      const payload = JSON.stringify({ theme: settings?.theme, customization: custom }, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ovio-look.json";
      a.click();
      URL.revokeObjectURL(url);
      flash("Exported ovio-look.json");
    } catch {
      flash("Export failed");
    }
  };

  const importPreset = (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        const nextCustom = normalizeCustomization(parsed.customization || parsed);
        const patch = { customization: nextCustom };
        if (typeof parsed.theme === "string" && parsed.theme) patch.theme = parsed.theme;
        update(patch).then(() => flash("Imported look preset")).catch(() => flash("Import failed"));
      } catch {
        flash("Invalid JSON preset");
      }
    };
    reader.readAsText(file);
  };

  const saveName = () => {
    const clean = name.trim();
    if (clean === (settings?.userName || "")) return;
    update({ userName: clean }).catch(() => {});
  };

  const pickTheme = (id, event) => {
    themeSwitchFx(id, event);
    update({ theme: id }).catch(() => {});
  };

  const previewTarget = section === "record" ? "record" : "home";
  const activeCorners = cornerTokens(custom.shell.corners);
  const activeDensity = densityTokens(custom.shell.density);
  const activeIconWeight = iconWeightValue(custom.shell.iconWeight);

  return (
    <div style={{
      flex: 1, display: "flex", overflow: "hidden", minWidth: 0,
      background: COLORS.windowBg, fontFamily: FONT,
    }}>
      <style>{CSS}</style>

      {/* LEFT SIDEBAR: section switcher + layout, geometry & visibility */}
      <aside
        className="ovio-custom-scroll ovio-custom-left"
        style={{
          width: 280, minWidth: 280, flexShrink: 0, padding: "18px 14px 40px",
          borderRight: `1px solid ${COLORS.border}`, background: COLORS.sidebarBg,
        }}
      >
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="ovio-custom-rail-item"
            style={{ marginBottom: 10, color: COLORS.textSecondary }}
          >
            <ArrowLeft size={14} /> All settings
          </button>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 6px", marginBottom: 4 }}>
          <div style={{
            fontSize: TYPE.eyebrow, fontWeight: 650, letterSpacing: "0.14em",
            textTransform: "uppercase", color: COLORS.textTertiary,
          }}>Customize Studio</div>
          {statusMsg && <span style={{ fontSize: 10.5, color: COLORS.textSecondary }}>{statusMsg}</span>}
        </div>
        <div style={{ fontSize: 11, color: COLORS.textTertiary, lineHeight: 1.45, padding: "0 6px", marginBottom: 12 }}>
          Tune global geometry, layouts, visibility, typography and colours live.
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 3, marginBottom: 16 }}>
          {SECTIONS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className="ovio-custom-rail-item"
                onClick={() => setSection(item.id)}
                aria-current={active}
                style={{
                  background: active ? COLORS.navActiveBg : "transparent",
                  color: active ? COLORS.text : COLORS.textSecondary,
                }}
              >
                {active && (
                  <span aria-hidden="true" style={{
                    position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)",
                    width: 2.5, height: 14, borderRadius: 1, background: COLORS.text,
                  }} />
                )}
                <Icon size={14} color={active ? COLORS.text : COLORS.textTertiary} />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* ---- SHELL & STYLE ---- */}
        {section === "shell" && (
          <>
            <SideGroup
              label="Geometry & depth"
              sub={`Radius ${activeCorners.card}px · padding ${activeDensity.padX}px · stroke ${activeIconWeight}`}
              action={
                <button
                  type="button"
                  onClick={() => resetSection("shell")}
                  title="Reset shell settings"
                  style={{ border: "none", background: "transparent", color: COLORS.textTertiary, cursor: "pointer", padding: 2, display: "flex", alignItems: "center", gap: 3, fontSize: 10.5 }}
                >
                  <RotateCcw size={11} /> Reset
                </button>
              }
            >
              <Row title="Corner style" stack>
                <SegBar value={custom.shell.corners} onChange={(v) => setShell({ corners: v })} options={CORNER_PRESETS} ariaLabel="Corner radius preset" />
              </Row>
              <Row title="Elevation depth" stack>
                <SegBar value={custom.shell.depth} onChange={(v) => setShell({ depth: v })} options={DEPTH_PRESETS} ariaLabel="Surface depth" />
              </Row>
              <Row title="Border contrast" stack>
                <SegBar value={custom.shell.borders} onChange={(v) => setShell({ borders: v })} options={BORDER_PRESETS} ariaLabel="Border contrast" />
              </Row>
              <Row title="Icon stroke weight" stack>
                <SegBar value={custom.shell.iconWeight} onChange={(v) => setShell({ iconWeight: v })} options={ICON_WEIGHTS} ariaLabel="Icon stroke weight" />
              </Row>
              <Row title="Workspace density" stack last>
                <SegBar value={custom.shell.density} onChange={(v) => setShell({ density: v })} options={DENSITY_PRESETS} ariaLabel="Workspace density" />
              </Row>
            </SideGroup>

            <SideGroup label="Navigation rail">
              <Row title="Sidebar mode" stack>
                <SegBar value={custom.shell.sidebarMode} onChange={(v) => setShell({ sidebarMode: v })} options={SIDEBAR_MODES} ariaLabel="Sidebar mode" />
              </Row>
              <Row title={`Sidebar width · ${custom.shell.sidebarWidth}px`} stack>
                <input
                  className="ovio-custom-range"
                  type="range" min={192} max={300} step={4}
                  value={custom.shell.sidebarWidth}
                  onChange={(e) => setShell({ sidebarWidth: Number(e.target.value) })}
                />
              </Row>
              {SHELL_ELEMENTS.map((el, idx) => (
                <Row key={el.id} title={el.label} sub={el.hint} last={idx === SHELL_ELEMENTS.length - 1}>
                  <Switch
                    on={custom.shell[el.id] !== false}
                    onChange={(v) => setShell({ [el.id]: v })}
                    label={el.label}
                  />
                </Row>
              ))}
            </SideGroup>

            <SideGroup label="Look preset" sub="Export or load your complete theme & layout setup.">
              <Row title="Backup & share" stack last>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  <button
                    type="button"
                    onClick={exportPreset}
                    style={{
                      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
                      border: `1px solid ${COLORS.borderStrong}`, background: COLORS.surface2,
                      color: COLORS.text, borderRadius: "var(--ovio-radius-chip, 7px)",
                      padding: "7px 10px", fontSize: 11.5, fontWeight: 560, cursor: "pointer", fontFamily: FONT,
                    }}
                  >
                    <Download size={12} /> Export
                  </button>
                  <button
                    type="button"
                    onClick={() => importRef.current?.click()}
                    style={{
                      display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
                      border: `1px solid ${COLORS.borderStrong}`, background: COLORS.surface2,
                      color: COLORS.text, borderRadius: "var(--ovio-radius-chip, 7px)",
                      padding: "7px 10px", fontSize: 11.5, fontWeight: 560, cursor: "pointer", fontFamily: FONT,
                    }}
                  >
                    <Upload size={12} /> Import
                  </button>
                  <input
                    ref={importRef}
                    type="file"
                    accept="application/json,.json"
                    style={{ display: "none" }}
                    onChange={(e) => { importPreset(e.target.files?.[0]); e.target.value = ""; }}
                  />
                </div>
              </Row>
            </SideGroup>
          </>
        )}

        {/* ---- HOME ---- */}
        {section === "home" && (
          <>
            <SideGroup
              label="Identity"
              action={
                <button
                  type="button"
                  onClick={() => resetSection("home")}
                  style={{ border: "none", background: "transparent", color: COLORS.textTertiary, cursor: "pointer", padding: 2, display: "flex", alignItems: "center", gap: 3, fontSize: 10.5 }}
                >
                  <RotateCcw size={11} /> Reset
                </button>
              }
            >
              <Row title="Greeting name" stack last>
                <input
                  className="ovio-custom-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={saveName}
                  onKeyDown={(e) => { if (e.key === "Enter") { saveName(); e.currentTarget.blur(); } }}
                  placeholder="Your name"
                  style={{
                    width: "100%", height: 32, padding: "0 9px", boxSizing: "border-box",
                    border: `1px solid ${COLORS.borderStrong}`, borderRadius: "var(--ovio-radius-chip, 7px)",
                    background: COLORS.surface2, color: COLORS.text, fontSize: 12.5, outline: "none",
                  }}
                />
              </Row>
            </SideGroup>

            <SideGroup label="Layout" sub="Ten arrangements for greeting and library.">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, padding: 8 }}>
                {HOME_LAYOUTS.map((layout) => (
                  <LayoutTile
                    key={layout.id}
                    layout={layout}
                    active={custom.home.layout === layout.id}
                    onClick={() => setHome({ layout: layout.id })}
                  />
                ))}
              </div>
            </SideGroup>

            <SideGroup label="Structure">
              <Row title="Default library view" stack>
                <SegBar value={custom.home.defaultView} onChange={(v) => setHome({ defaultView: v })} options={HOME_VIEW_MODES} ariaLabel="Default library view" />
              </Row>
              <Row title="Card style" stack>
                <SegBar value={custom.home.cardStyle} onChange={(v) => setHome({ cardStyle: v })} options={HOME_CARD_STYLES} ariaLabel="Card style" />
              </Row>
              <Row title="Grid spacing" stack>
                <SegBar value={custom.home.gridGap} onChange={(v) => setHome({ gridGap: v })} options={HOME_GRID_GAPS} ariaLabel="Grid spacing" />
              </Row>
              <Row
                title={custom.home.maxWidth > 0 ? `Max width · ${custom.home.maxWidth}px` : `Max width · Preset (${homeLayout(custom.home.layout).width}px)`}
                stack
                last
              >
                <input
                  className="ovio-custom-range"
                  type="range" min={720} max={1560} step={20}
                  value={custom.home.maxWidth || homeLayout(custom.home.layout).width}
                  onChange={(e) => setHome({ maxWidth: Number(e.target.value) })}
                />
                {custom.home.maxWidth > 0 && (
                  <button
                    type="button"
                    onClick={() => setHome({ maxWidth: 0 })}
                    style={{ alignSelf: "flex-start", border: "none", background: "transparent", color: COLORS.textTertiary, fontSize: 10.5, cursor: "pointer", padding: 0 }}
                  >
                    Follow preset width
                  </button>
                )}
              </Row>
            </SideGroup>

            <SideGroup label="Visible elements" sub="Show or hide every section on Home.">
              {HOME_ELEMENTS.map((el, idx) => (
                <Row key={el.id} title={el.label} sub={el.hint} last={idx === HOME_ELEMENTS.length - 1}>
                  <Switch
                    on={custom.home[el.id] !== false}
                    onChange={(v) => setHome({ [el.id]: v })}
                    label={el.label}
                  />
                </Row>
              ))}
            </SideGroup>
          </>
        )}

        {/* ---- RECORD ---- */}
        {section === "record" && (
          <>
            <SideGroup
              label="Stage layout"
              sub="Ten arrangements for sidebar, stage, and transcript."
              action={
                <button
                  type="button"
                  onClick={() => resetSection("record")}
                  style={{ border: "none", background: "transparent", color: COLORS.textTertiary, cursor: "pointer", padding: 2, display: "flex", alignItems: "center", gap: 3, fontSize: 10.5 }}
                >
                  <RotateCcw size={11} /> Reset
                </button>
              }
            >
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, padding: 8 }}>
                {RECORDER_LAYOUTS.map((layout) => (
                  <LayoutTile
                    key={layout.id}
                    layout={layout}
                    active={custom.recorder.layout === layout.id}
                    onClick={() => setRecorder({ layout: layout.id })}
                  />
                ))}
              </div>
            </SideGroup>

            <SideGroup label="Instrument style">
              <Row title="Stage frame" stack>
                <SegBar value={custom.recorder.stageFrame} onChange={(v) => setRecorder({ stageFrame: v })} options={REC_STAGE_FRAMES} ariaLabel="Stage frame" />
              </Row>
              <Row title="Waveform style" stack>
                <SegBar value={custom.recorder.waveStyle} onChange={(v) => setRecorder({ waveStyle: v })} options={REC_WAVE_STYLES} ariaLabel="Waveform style" />
              </Row>
              <Row title="Timer size" stack>
                <SegBar value={custom.recorder.timerSize} onChange={(v) => setRecorder({ timerSize: v })} options={REC_TIMER_SIZES} ariaLabel="Timer size" />
              </Row>
              <Row title="Timer weight" stack>
                <SegBar value={custom.recorder.timerWeight} onChange={(v) => setRecorder({ timerWeight: v })} options={REC_TIMER_WEIGHTS} ariaLabel="Timer weight" />
              </Row>
              <Row title={`Transcript panel width · ${custom.recorder.panelWidth}px`} stack last>
                <input
                  className="ovio-custom-range"
                  type="range" min={300} max={580} step={10}
                  value={custom.recorder.panelWidth}
                  onChange={(e) => setRecorder({ panelWidth: Number(e.target.value) })}
                />
              </Row>
            </SideGroup>

            <SideGroup label="Visible elements">
              {REC_ELEMENTS.map((el, idx) => (
                <Row key={el.id} title={el.label} sub={el.hint} last={idx === REC_ELEMENTS.length - 1}>
                  <Switch
                    on={custom.recorder[el.id] !== false}
                    onChange={(v) => setRecorder({ [el.id]: v })}
                    label={el.label}
                  />
                </Row>
              ))}
            </SideGroup>
          </>
        )}

        {/* ---- THEME ---- */}
        {section === "theme" && (
          <SideGroup label="Motion" sub="Controls transitions across the app.">
            <Row title="Animations" stack last>
              <SegBar
                value={settings?.animations || "full"}
                onChange={(level) => update({ animations: level }).catch(() => {})}
                options={[
                  { id: "full", label: "Full" },
                  { id: "reduced", label: "Reduced" },
                  { id: "off", label: "Off" },
                ]}
                ariaLabel="Animation level"
              />
            </Row>
          </SideGroup>
        )}
      </aside>

      {/* CENTER: Live interactive preview */}
      <main style={{
        flex: 1, minWidth: 0, display: "flex", flexDirection: "column",
        padding: "16px 18px", overflow: "hidden",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <div style={{ fontSize: 11.5, color: COLORS.textTertiary }}>
            Live preview · <span style={{ color: COLORS.text, fontWeight: 560 }}>
              {section === "theme" ? "Theme showcase" : previewTarget === "home" ? "Home screen" : "Record screen"}
            </span>
          </div>
          <div style={{ fontSize: 11, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>
            {custom.shell.corners} · {custom.shell.density} · {custom.shell.iconWeight} stroke
          </div>
        </div>

        <div style={{
          flex: 1, minHeight: 0,
          borderRadius: "var(--ovio-radius-card, 14px)",
          border: `1px solid ${COLORS.border}`,
          overflow: "hidden",
          background: COLORS.windowBg,
          boxShadow: COLORS.cardShadow,
          display: "flex",
        }}>
          {section === "theme" ? (
            <div className="ovio-custom-scroll" style={{ flex: 1, padding: "22px 24px" }}>
              <div style={{ fontSize: 16, fontWeight: 620, color: COLORS.text, letterSpacing: "-0.02em", marginBottom: 4 }}>
                25 themes
              </div>
              <div style={{ fontSize: 12, color: COLORS.textSecondary, marginBottom: 16 }}>
                Every palette updates surfaces, borders, text, and charts live across the whole desktop app.
              </div>
              <ThemeGrid value={settings?.theme || "light"} onChange={pickTheme} />
            </div>
          ) : previewTarget === "record" ? (
            <RecorderPreview custom={custom} font={custom.fonts.recorder} />
          ) : (
            <div style={{ flex: 1, minWidth: 0, overflow: "hidden", display: "flex" }}>
              <Dashboard
                projects={projects}
                recordingsBySub={{}}
                onOpenProject={() => {}}
                onOpenGeneral={() => {}}
                onStartRecording={() => {}}
                onCreateProject={() => {}}
                onOpenPalette={() => {}}
                preview
              />
            </div>
          )}
        </div>
      </main>

      {/* RIGHT SIDEBAR: Typography, colours & project card customization */}
      <aside
        className="ovio-custom-scroll ovio-custom-right"
        style={{
          width: 288, minWidth: 288, flexShrink: 0, padding: "18px 14px 40px",
          borderLeft: `1px solid ${COLORS.border}`, background: COLORS.sidebarBg,
        }}
      >
        <div style={{
          fontSize: TYPE.eyebrow, fontWeight: 650, letterSpacing: "0.14em",
          textTransform: "uppercase", color: COLORS.textTertiary,
          padding: "0 2px", marginBottom: 10,
        }}>
          {section === "record" ? "Record styling" : section === "theme" ? "Active tokens" : "Colours & type"}
        </div>

        {(section === "home" || section === "shell") && (
          <>
            <SideGroup label="Typography">
              <Row title="Home font" stack last>
                <select
                  className="ovio-custom-select"
                  value={custom.fonts.home}
                  onChange={(e) => setFont("home", e.target.value)}
                >
                  {FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              </Row>
            </SideGroup>

            <SideGroup label="Home colours" sub="Click a swatch or custom picker. × resets to theme.">
              {HOME_COLOR_TARGETS.map((target, idx) => (
                <ColorRow
                  key={target.id}
                  label={target.label}
                  hint={target.hint}
                  value={custom.home.colors[target.id] || ""}
                  onChange={(hex) => setHome({ colors: { [target.id]: hex } })}
                  last={idx === HOME_COLOR_TARGETS.length - 1}
                />
              ))}
            </SideGroup>

            {orderedProjects.length > 0 && (
              <SideGroup label="Project cards" sub="Reorder, symbol & subtle tint.">
                {orderedProjects.map((p, idx) => {
                  const meta = custom.projects[p.id] || { color: "", icon: "" };
                  return (
                    <div key={p.id} style={{
                      padding: "9px 11px",
                      borderBottom: idx === orderedProjects.length - 1 ? "none" : `1px solid ${COLORS.border}`,
                      display: "flex", flexDirection: "column", gap: 7,
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span style={{
                          width: 20, height: 20, borderRadius: 4, flexShrink: 0,
                          display: "inline-flex", alignItems: "center", justifyContent: "center",
                          background: meta.color ? withAlpha(meta.color, 0.14) : COLORS.surfaceWell,
                          border: `1px solid ${meta.color ? withAlpha(meta.color, 0.4) : COLORS.border}`,
                          fontSize: 11, color: meta.color ? inkOn(withAlpha(meta.color, 0.14)) === "#FFFFFF" ? COLORS.text : meta.color : COLORS.textSecondary,
                        }}>
                          {meta.icon || p.name?.[0]?.toUpperCase() || "P"}
                        </span>
                        <span style={{ flex: 1, minWidth: 0, fontSize: 12, fontWeight: 560, color: COLORS.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {p.name}
                        </span>
                        <button type="button" onClick={() => moveProject(p.id, -1)} disabled={idx === 0} title="Move up"
                          style={{ border: "none", background: "transparent", color: idx === 0 ? COLORS.textTertiary : COLORS.textSecondary, opacity: idx === 0 ? 0.35 : 1, cursor: idx === 0 ? "default" : "pointer", padding: 2 }}>
                          <ArrowUp size={12} />
                        </button>
                        <button type="button" onClick={() => moveProject(p.id, 1)} disabled={idx === orderedProjects.length - 1} title="Move down"
                          style={{ border: "none", background: "transparent", color: idx === orderedProjects.length - 1 ? COLORS.textTertiary : COLORS.textSecondary, opacity: idx === orderedProjects.length - 1 ? 0.35 : 1, cursor: idx === orderedProjects.length - 1 ? "default" : "pointer", padding: 2 }}>
                          <ArrowDown size={12} />
                        </button>
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 3 }}>
                        {PROJECT_ICONS.slice(0, 12).map((sym) => {
                          const on = meta.icon === sym;
                          return (
                            <button
                              key={sym || "none"}
                              type="button"
                              onClick={() => setProjectMeta(p.id, { icon: sym })}
                              title={sym || "Default letter"}
                              style={{
                                width: 20, height: 20, borderRadius: 4, padding: 0,
                                border: `1px solid ${on ? COLORS.text : COLORS.border}`,
                                background: on ? COLORS.surfaceWell : "transparent",
                                color: COLORS.text, fontSize: 10.5, cursor: "pointer",
                              }}
                            >
                              {sym || "A"}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </SideGroup>
            )}
          </>
        )}

        {section === "record" && (
          <>
            <SideGroup label="Typography">
              <Row title="Recorder font" stack last>
                <select
                  className="ovio-custom-select"
                  value={custom.fonts.recorder}
                  onChange={(e) => setFont("recorder", e.target.value)}
                >
                  {FONTS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
                </select>
              </Row>
            </SideGroup>

            <SideGroup label="Recorder colours" sub="Empty swatch follows the active theme.">
              {REC_COLOR_TARGETS.map((target, idx) => (
                <ColorRow
                  key={target.id}
                  label={target.label}
                  hint={target.hint}
                  value={custom.recorder.colors[target.id] || ""}
                  onChange={(hex) => setRecorder({ colors: { [target.id]: hex } })}
                  last={idx === REC_COLOR_TARGETS.length - 1}
                />
              ))}
            </SideGroup>
          </>
        )}

        {section === "theme" && (
          <SideGroup label="Surface summary" sub="Live derived tokens from the selected theme.">
            {[
              { label: "Window", hex: COLORS.windowBg },
              { label: "Sidebar", hex: COLORS.sidebarBg },
              { label: "Surface", hex: COLORS.surface },
              { label: "Well", hex: COLORS.surfaceWell },
              { label: "Text", hex: COLORS.text },
              { label: "Primary CTA", hex: CTA.bg },
            ].map((tok, idx, arr) => (
              <Row key={tok.label} title={tok.label} sub={tok.hex} last={idx === arr.length - 1}>
                <span style={{
                  width: 22, height: 22, borderRadius: 5,
                  background: tok.hex, border: `1px solid ${COLORS.borderStrong}`, flexShrink: 0,
                }} />
              </Row>
            ))}
            <Row title="Quick font check" stack last>
              <div style={{ fontSize: 11.5, color: COLORS.textSecondary, display: "flex", alignItems: "center", gap: 6 }}>
                <Check size={12} color={COLORS.text} />
                Home: {FONTS.find((f) => f.id === custom.fonts.home)?.label || "System"} · Record: {FONTS.find((f) => f.id === custom.fonts.recorder)?.label || "System"}
              </div>
            </Row>
          </SideGroup>
        )}
      </aside>
    </div>
  );
}
