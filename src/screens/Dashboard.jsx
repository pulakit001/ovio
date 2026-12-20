import { useEffect, useMemo, useRef, useState } from "react";
import {
  IconArrowUpRight,
  IconBars,
  IconCalendar,
  IconClock,
  IconClose,
  IconCommand,
  IconDoc,
  IconEdit,
  IconFolder,
  IconGrid,
  IconHelp,
  IconInbox,
  IconMic,
  IconNode,
  IconPlus,
  IconReturn,
  IconRows,
  IconSession,
  IconSignal,
  IconTrend,
} from "../ui/icons";
import { COLORS, CTA, FONT, RADIUS } from "../ui/theme";
import { askLibrary } from "../services/ai";
import { resolveWorkspaceNavigation, workspaceContext } from "../services/workspaceSearch";
import { useSettings } from "../context/SettingsContext";
import { PrimaryButton, StatTile } from "../ui/kit";
import AnalyticsOverlay from "./DashboardAnalytics";
import {
  PROJECT_ICONS,
  densityTokens,
  fontStack,
  gridGapValue,
  homeLayout,
  inkOn,
  normalizeCustomization,
  orderProjects,
  withAlpha,
} from "../ui/customization";

const GENERAL_PROJECT_ID = "general-folder-project";
const GENERAL_SUB_ID = "general-folder-sub";
const DAY_MS = 86400000;

const DASH_CSS = `
@keyframes ovioLibraryEnter {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
.library-search-tray {
  border-radius: var(--ovio-radius-panel, 13px);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.library-chip {
  appearance: none;
  border: none;
  border-radius: var(--ovio-radius-chip, 7px);
  padding: 0 11px;
  height: 30px;
  max-width: 260px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: inherit;
  font-size: 12px;
  font-weight: 520;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}
.library-search-bar {
  appearance: none;
  width: 100%;
  height: 46px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 6px;
  border-radius: var(--ovio-radius-chip, 9px);
  margin: 0;
  box-sizing: border-box;
  transition: border-color 160ms ease;
}
.library-search-bar:focus-within { border-color: var(--ovio-border-strong) !important; }
.library-ask-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: none;
  outline: none;
  background: transparent;
  font-family: inherit;
  font-size: 14px;
  font-weight: 450;
}
.library-ask-input::placeholder { color: var(--ovio-text); opacity: 0.42; }
.library-ask-ghost {
  width: 30px; height: 30px; flex-shrink: 0;
  display: flex; align-items: center; justify-content: center;
  border: none; border-radius: 6px; background: transparent; cursor: pointer;
}
.library-ask-ghost:hover { background: var(--ovio-surface2); color: var(--ovio-text) !important; }
.library-skeleton { display: block; height: 11px; border-radius: 4px; opacity: 0.65; }
.library-answer {
  border-radius: var(--ovio-radius-tile, 10px);
  padding: 14px 16px 12px;
  animation: ovioLibraryEnter 200ms ease-out both;
}
.library-cite {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 18px; height: 18px; padding: 0 5px; margin: 0 2px;
  border: none; border-radius: 4px; vertical-align: 1px;
  font-family: inherit; font-size: 10.5px; font-weight: 650; cursor: pointer;
}
.library-cite:hover { color: var(--ovio-text) !important; }
.library-source {
  display: inline-flex; align-items: center; gap: 7px; max-width: 260px;
  height: 28px; padding: 0 9px; border-radius: 6px; background: transparent;
  font-family: inherit; font-size: 12px; font-weight: 540; cursor: pointer;
}
.library-source:hover { border-color: var(--ovio-border-strong) !important; color: var(--ovio-text) !important; background: var(--ovio-surface2); }
.library-project-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
}
.library-project-grid.is-wide { grid-template-columns: repeat(auto-fill, minmax(360px, 1fr)); }
.library-project-grid.is-dense { grid-template-columns: repeat(auto-fill, minmax(236px, 1fr)); }
.library-project-grid.is-list { grid-template-columns: 1fr; }
.library-project-grid.is-list .library-project-card { min-height: 0; }
.library-project-card {
  appearance: none;
  width: 100%;
  min-width: 0;
  min-height: 196px;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  text-align: left;
  color: var(--ovio-text);
  border-radius: var(--ovio-radius-card, 16px);
  padding: 0;
  overflow: hidden;
  cursor: pointer;
  font-family: inherit;
  transition: border-color 150ms ease, background-color 150ms ease, transform 160ms cubic-bezier(.16,1,.3,1);
}
.library-project-card:hover {
  border-color: var(--ovio-border-strong) !important;
  transform: translateY(-1px);
}
.library-project-card:hover .library-project-arrow { transform: translate(2px, -2px); color: var(--ovio-text); }
.library-project-arrow { transition: transform 160ms cubic-bezier(.16,1,.3,1), color 150ms ease; }
.library-project-edit { opacity: 0; transition: opacity 140ms ease; }
.library-project-card:hover .library-project-edit,
.library-project-card:focus-within .library-project-edit { opacity: 1; }
@media (hover: none) { .library-project-edit { opacity: 1; } }
.library-project-rename {
  width: 100%; box-sizing: border-box; margin: -3px 0; padding: 3px 8px;
  border: 1px solid var(--ovio-border-strong); border-radius: 7px;
  background: var(--ovio-surface2); color: var(--ovio-text);
  font-family: inherit; font-size: 18px; font-weight: 620; letter-spacing: -0.022em; outline: none;
}
.library-new-cta {
  display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px;
  border-radius: var(--ovio-radius-chip, 8px);
  border: 1px solid var(--ovio-border); background: var(--ovio-surface);
  font-family: inherit; font-size: 12px; font-weight: 560; cursor: pointer;
}
.library-new-cta:hover { border-color: var(--ovio-border-strong); background: var(--ovio-surface2); }
.library-new-input {
  width: 190px; height: 32px; box-sizing: border-box; padding: 0 10px;
  border-radius: var(--ovio-radius-chip, 8px); border: 1px solid var(--ovio-text);
  background: var(--ovio-surface2); color: var(--ovio-text);
  font-family: inherit; font-size: 12.5px; outline: none;
}
.library-asymmetric-band {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
}
.ovio-timeline-scroll::-webkit-scrollbar { height: 7px; }
.ovio-timeline-scroll::-webkit-scrollbar-thumb { background: var(--ovio-border-strong); border-radius: 3px; }
@media (max-width: 980px) { .library-asymmetric-band { grid-template-columns: 1fr; } }
@media (max-width: 820px) { .library-project-grid { grid-template-columns: 1fr; } }
@media (max-width: 620px) {
  .library-page { padding-left: 18px !important; padding-right: 18px !important; }
  .library-greeting-title { font-size: 26px !important; }
}
`;

function formatDate(timestamp) {
  const date = new Date(timestamp);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

function formatLatest(timestamp) {
  if (!timestamp) return "No sessions yet";
  return `Last: ${formatDate(timestamp)}`;
}

function formatDurCompact(sec) {
  if (!sec || sec <= 0) return "0m";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
const byNewest = (recordings) => (recordings || []).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

function greetingFor(hour) {
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

function useFirstName() {
  const { settings } = useSettings();
  const saved = String(settings?.userName || "").trim();
  const [name, setName] = useState("");
  useEffect(() => {
    if (saved) return undefined;
    let alive = true;
    window.electronAPI?.userName?.()
      .then((full) => {
        const first = String(full || "").trim().split(/\s+/)[0] || "";
        if (alive) setName(first ? first.charAt(0).toUpperCase() + first.slice(1) : "");
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [saved]);
  return saved || name;
}

function smoothPath(points) {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx.toFixed(1)} ${p0.y.toFixed(1)}, ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function ProjectSparkline({ recordings, strokeColor }) {
  const series = useMemo(() => {
    const today = startOfDay(new Date()).getTime();
    return Array.from({ length: 7 }, (_, i) => {
      const start = today - (6 - i) * DAY_MS;
      const end = start + DAY_MS;
      return (recordings || [])
        .filter((r) => r.createdAt >= start && r.createdAt < end)
        .reduce((acc, r) => acc + Math.max(1, Math.round((r.duration || 0) / 60)), 0);
    });
  }, [recordings]);

  const max = Math.max(1, ...series);
  const hasAny = series.some((v) => v > 0);
  const w = 104;
  const h = 32;
  const pts = series.map((v, i) => ({
    x: 4 + (i / 6) * (w - 8),
    y: hasAny ? h - 5 - (v / max) * (h - 10) : h - 7,
  }));
  const lineD = smoothPath(pts);
  const areaD = `${lineD} L ${pts[pts.length - 1].x} ${h} L ${pts[0].x} ${h} Z`;
  const peakIdx = series.reduce((best, v, i, arr) => (v > arr[best] ? i : best), 0);
  const stroke = strokeColor || COLORS.textSecondary;
  const gradId = useMemo(() => `sp-${Math.random().toString(36).slice(2, 8)}`, []);

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: "visible", flexShrink: 0 }} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity={hasAny ? 0.16 : 0.04} />
          <stop offset="100%" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#${gradId})`} />
      <path d={lineD} fill="none" stroke={hasAny ? stroke : COLORS.borderStrong} strokeWidth="1.5" strokeLinecap="round" />
      {hasAny && <circle cx={pts[peakIdx].x} cy={pts[peakIdx].y} r="2.5" fill={COLORS.surface} stroke={stroke} strokeWidth="1.5" />}
    </svg>
  );
}

function CadenceChartCard({ recordings, onOpenAnalytics, chartColor }) {
  const [days, setDays] = useState(14);
  const [hoverIdx, setHoverIdx] = useState(null);
  const stroke = chartColor || COLORS.text;

  const series = useMemo(() => {
    const end = startOfDay(new Date()).getTime();
    return Array.from({ length: days }, (_, i) => {
      const start = end - (days - 1 - i) * DAY_MS;
      const next = start + DAY_MS;
      const dayRecs = recordings.filter((r) => r.createdAt >= start && r.createdAt < next);
      const mins = Math.round(dayRecs.reduce((acc, r) => acc + (r.duration || 0), 0) / 60);
      return {
        idx: i,
        label: new Date(start).toLocaleDateString([], { month: "short", day: "numeric" }),
        count: dayRecs.length,
        mins,
      };
    });
  }, [recordings, days]);

  const rolling = useMemo(() => {
    return series.map((_, i) => {
      const slice = series.slice(Math.max(0, i - 2), Math.min(series.length, i + 1));
      return slice.reduce((s, d) => s + d.mins, 0) / slice.length;
    });
  }, [series]);

  const maxVal = Math.max(10, ...series.map((d) => d.mins), ...rolling);
  const W = 560;
  const H = 186;
  const padL = 32;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const pts = series.map((d, i) => ({
    x: padL + (i / Math.max(1, series.length - 1)) * plotW,
    y: padT + plotH - (d.mins / maxVal) * plotH,
  }));
  const rollPts = rolling.map((v, i) => ({
    x: padL + (i / Math.max(1, series.length - 1)) * plotW,
    y: padT + plotH - (v / maxVal) * plotH,
  }));

  const mainLine = smoothPath(pts);
  const areaPath = `${mainLine} L ${pts[pts.length - 1].x} ${padT + plotH} L ${pts[0].x} ${padT + plotH} Z`;
  const rollLine = smoothPath(rollPts);
  const activePoint = hoverIdx !== null ? series[hoverIdx] : null;
  const activeCoord = hoverIdx !== null ? pts[hoverIdx] : null;
  const totalWindowMins = series.reduce((s, d) => s + d.mins, 0);
  const totalWindowSessions = series.reduce((s, d) => s + d.count, 0);

  return (
    <div
      style={{
        backgroundColor: COLORS.surface,
        backgroundImage: COLORS.cardSheen,
        border: `1px solid var(--ovio-border, ${COLORS.border})`,
        borderRadius: `var(--ovio-radius-card, ${RADIUS.card}px)`,
        boxShadow: `var(--ovio-shadow-card, ${COLORS.cardShadow})`,
        padding: "18px 20px 16px",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 14, fontWeight: 620, color: COLORS.text, letterSpacing: "-0.015em" }}>
              Recording cadence
            </span>
            <span style={{ fontSize: 11.5, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>
              {totalWindowSessions} {totalWindowSessions === 1 ? "session" : "sessions"} · {totalWindowMins}m
            </span>
          </div>
          <div style={{ fontSize: 11.5, color: COLORS.textTertiary, marginTop: 2 }}>
            Minutes captured per day vs 3-day rolling average
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <div style={{ display: "inline-flex", backgroundColor: COLORS.surfaceWell, border: `1px solid var(--ovio-border, ${COLORS.border})`, borderRadius: 7, padding: 2 }}>
            {[14, 30].map((d) => {
              const on = days === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  style={{
                    border: "none", borderRadius: 5, padding: "4px 9px",
                    backgroundColor: on ? COLORS.surface : "transparent",
                    color: on ? COLORS.text : COLORS.textTertiary,
                    fontSize: 11, fontWeight: on ? 620 : 500, cursor: "pointer",
                  }}
                >
                  {d}d
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => onOpenAnalytics("year")}
            style={{
              display: "inline-flex", alignItems: "center", gap: 5,
              border: `1px solid var(--ovio-border, ${COLORS.border})`, borderRadius: 7,
              backgroundColor: "transparent", color: COLORS.textSecondary,
              fontSize: 11, fontWeight: 560, padding: "5px 9px", cursor: "pointer",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = COLORS.borderStrong; e.currentTarget.style.color = COLORS.text; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = COLORS.border; e.currentTarget.style.color = COLORS.textSecondary; }}
          >
            <IconBars size={12} /> Analytics
          </button>
        </div>
      </div>

      <div style={{ position: "relative", width: "100%", flex: 1 }}>
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: 190, display: "block", overflow: "visible" }}>
          <defs>
            <pattern id="ovioCadenceHatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="6" stroke={stroke} strokeWidth="1" strokeOpacity="0.14" />
            </pattern>
            <linearGradient id="ovioCadenceFade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity="0.14" />
              <stop offset="100%" stopColor={stroke} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((t, gi) => {
            const y = padT + plotH * (1 - t);
            const val = Math.round(maxVal * t);
            return (
              <g key={gi}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke={COLORS.chartGrid} strokeWidth="1" />
                <text x={padL - 7} y={y + 3.5} textAnchor="end" fontSize="9.5" fill={COLORS.textTertiary} style={{ fontVariantNumeric: "tabular-nums" }}>
                  {val}m
                </text>
              </g>
            );
          })}

          <path d={areaPath} fill="url(#ovioCadenceFade)" />
          <path d={areaPath} fill="url(#ovioCadenceHatch)" />
          <path d={rollLine} fill="none" stroke={COLORS.chartMuted} strokeWidth="1.4" strokeDasharray="4 4" />
          <path d={mainLine} fill="none" stroke={stroke} strokeWidth="1.9" strokeLinecap="round" />

          {series.map((d, i) => {
            const step = days === 14 ? 2 : 5;
            if (i % step !== 0 && i !== series.length - 1) return null;
            return (
              <text key={d.idx} x={pts[i].x} y={H - 6} textAnchor="middle" fontSize="9.5" fill={hoverIdx === i ? COLORS.text : COLORS.textTertiary} fontWeight={hoverIdx === i ? "600" : "400"}>
                {d.label}
              </text>
            );
          })}

          {activeCoord && activePoint && (
            <g>
              <line x1={activeCoord.x} y1={padT} x2={activeCoord.x} y2={padT + plotH} stroke={COLORS.borderStrong} strokeWidth="1" strokeDasharray="2 2" />
              <circle cx={activeCoord.x} cy={activeCoord.y} r="4.2" fill={COLORS.surface} stroke={stroke} strokeWidth="2" />
              <g transform={`translate(${Math.min(Math.max(activeCoord.x - 54, padL), W - 122)}, ${Math.max(padT - 6, activeCoord.y - 44)})`}>
                <rect width="108" height="32" rx="6" fill={COLORS.chartTooltipBg} />
                <text x="54" y="13.5" textAnchor="middle" fontSize="9.5" fontWeight="600" fill={COLORS.chartTooltipFg}>{activePoint.label}</text>
                <text x="54" y="25.5" textAnchor="middle" fontSize="9.5" fill={COLORS.chartTooltipFg} opacity="0.86">
                  {activePoint.mins}m · {activePoint.count} {activePoint.count === 1 ? "rec" : "recs"}
                </text>
              </g>
            </g>
          )}

          {series.map((d, i) => {
            const colW = plotW / series.length;
            return (
              <rect
                key={d.idx}
                x={pts[i].x - colW / 2}
                y={padT}
                width={colW}
                height={plotH + 14}
                fill="transparent"
                style={{ cursor: "crosshair" }}
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function RecentSessionsCard({ recordings, onSelectRecording, onOpenAnalytics }) {
  const recent = recordings.slice(0, 5);
  return (
    <div
      style={{
        backgroundColor: COLORS.surface,
        backgroundImage: COLORS.cardSheen,
        border: `1px solid var(--ovio-border, ${COLORS.border})`,
        borderRadius: `var(--ovio-radius-card, ${RADIUS.card}px)`,
        boxShadow: `var(--ovio-shadow-card, ${COLORS.cardShadow})`,
        padding: "18px 18px 14px",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
        <span style={{ fontSize: 14, fontWeight: 620, color: COLORS.text, letterSpacing: "-0.015em" }}>
          Recent sessions
        </span>
        <button
          type="button"
          onClick={() => onOpenAnalytics("meetings")}
          style={{ border: "none", backgroundColor: "transparent", color: COLORS.textTertiary, fontSize: 11.5, fontWeight: 560, cursor: "pointer", padding: 0 }}
          onMouseEnter={(e) => { e.currentTarget.style.color = COLORS.text; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = COLORS.textTertiary; }}
        >
          See all
        </button>
      </div>

      <div style={{
        display: "grid",
        gridTemplateColumns: "minmax(0, 1.5fr) minmax(0, 0.9fr) auto",
        gap: 10,
        padding: "0 8px 7px",
        borderBottom: `1px solid var(--ovio-border, ${COLORS.border})`,
        fontSize: 10.5, fontWeight: 600, color: COLORS.textTertiary, textTransform: "uppercase", letterSpacing: "0.06em",
      }}>
        <span>Session</span>
        <span>Project</span>
        <span style={{ textAlign: "right" }}>Length</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 6, flex: 1 }}>
        {recent.map((rec) => (
          <button
            key={rec.id}
            type="button"
            onClick={() => onSelectRecording(rec.pid, rec.sid, rec)}
            style={{
              width: "100%",
              display: "grid",
              gridTemplateColumns: "minmax(0, 1.5fr) minmax(0, 0.9fr) auto",
              alignItems: "center",
              gap: 10,
              padding: "8px 8px",
              borderRadius: 7,
              border: "none",
              backgroundColor: "transparent",
              textAlign: "left",
              cursor: "pointer",
              fontFamily: FONT,
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = COLORS.surface2; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <span
                style={{
                  width: 5, height: 5, borderRadius: 1, flexShrink: 0,
                  backgroundColor: rec.aiNotes ? COLORS.text : COLORS.borderStrong,
                }}
                title={rec.aiNotes ? "AI summary ready" : "Recorded session"}
              />
              <span style={{ fontSize: 12.5, fontWeight: 560, color: COLORS.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {rec.label || "Untitled Recording"}
              </span>
            </div>
            <span style={{ fontSize: 11.5, color: COLORS.textTertiary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {rec.projectName}
            </span>
            <span style={{ fontSize: 11.5, color: COLORS.textSecondary, fontVariantNumeric: "tabular-nums", textAlign: "right", whiteSpace: "nowrap" }}>
              {formatDurCompact(rec.duration)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ChronologicalTimeline({ recordings, onSelectRecording }) {
  const scrollerRef = useRef(null);
  const [activeDayKey, setActiveDayKey] = useState(null);

  const dayGroups = useMemo(() => {
    const map = new Map();
    recordings.forEach((rec) => {
      const d = startOfDay(new Date(rec.createdAt || Date.now()));
      const key = d.toISOString().slice(0, 10);
      if (!map.has(key)) {
        map.set(key, {
          key,
          ts: d.getTime(),
          monthDay: d.toLocaleDateString([], { month: "short", day: "numeric" }),
          weekday: d.toLocaleDateString([], { weekday: "short" }),
          items: [],
        });
      }
      map.get(key).items.push(rec);
    });
    return Array.from(map.values()).sort((a, b) => b.ts - a.ts);
  }, [recordings]);

  const jumpToDay = (key) => {
    setActiveDayKey(key);
    scrollerRef.current?.querySelector(`[data-day="${key}"]`)?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });
  };

  if (recordings.length === 0) {
    return (
      <div style={{
        backgroundColor: COLORS.surface, border: `1px solid var(--ovio-border, ${COLORS.border})`, borderRadius: `var(--ovio-radius-card, ${RADIUS.card}px)`,
        padding: "36px 24px", textAlign: "center", color: COLORS.textTertiary, fontSize: 13,
      }}>
        Record your first session to see your chronological meeting timeline here.
      </div>
    );
  }

  return (
    <div style={{
      backgroundColor: COLORS.surface,
      backgroundImage: COLORS.cardSheen,
      border: `1px solid var(--ovio-border, ${COLORS.border})`,
      borderRadius: `var(--ovio-radius-card, ${RADIUS.card}px)`,
      boxShadow: `var(--ovio-shadow-card, ${COLORS.cardShadow})`,
      overflow: "hidden",
    }}>
      <div ref={scrollerRef} className="ovio-timeline-scroll" style={{ position: "relative", display: "flex", overflowX: "auto", padding: "22px 22px 24px" }}>
        {dayGroups.map((group, gi) => (
          <div
            key={group.key}
            data-day={group.key}
            style={{
              minWidth: 310, maxWidth: 340, flexShrink: 0, position: "relative",
              paddingRight: 24, borderLeft: gi === 0 ? "none" : `1px dashed var(--ovio-border, ${COLORS.border})`,
              paddingLeft: gi === 0 ? 0 : 22,
            }}
          >
            <div style={{ position: "relative", display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <div style={{
                width: 28, height: 28, borderRadius: 7,
                backgroundColor: gi === 0 ? CTA.bg : COLORS.surfaceWell,
                border: `1px solid ${gi === 0 ? CTA.bg : COLORS.borderStrong}`,
                color: gi === 0 ? CTA.fg : COLORS.text,
                display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
              }}>
                <IconCalendar size={13} />
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 640, color: COLORS.text, letterSpacing: "-0.015em" }}>{group.monthDay}</div>
                <div style={{ fontSize: 11, color: COLORS.textTertiary }}>{group.weekday} · {plural(group.items.length, "session")}</div>
              </div>
              <div style={{ flex: 1, height: 1, backgroundColor: COLORS.border, marginLeft: 4 }} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10, paddingLeft: 14, borderLeft: `1.5px solid ${COLORS.borderStrong}` }}>
              {group.items.map((rec) => {
                const lineCount = rec.transcript?.length || 0;
                const snippet = (rec.aiNotes || rec.notesDraft || "")
                  .replace(/^#+\s*/gm, "")
                  .replace(/[*_`>-]/g, "")
                  .split("\n")
                  .map((l) => l.trim())
                  .find((l) => l.length > 18);
                const bars = Array.from({ length: 14 }, (_, bi) => 4 + (((rec.duration || 12) + lineCount * 3 + bi * 7) % 14));

                return (
                  <div key={rec.id} style={{ position: "relative", paddingLeft: 14 }}>
                    <svg width="14" height="24" viewBox="0 0 14 24" style={{ position: "absolute", left: -1.5, top: 14, pointerEvents: "none" }} aria-hidden="true">
                      <path d="M 0 0 Q 0 14 14 14" fill="none" stroke={COLORS.borderStrong} strokeWidth="1.5" />
                    </svg>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectRecording(rec.pid, rec.sid, rec)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelectRecording(rec.pid, rec.sid, rec); } }}
                      style={{
                        backgroundColor: COLORS.surfaceWell,
                        border: `1px solid var(--ovio-border, ${COLORS.border})`,
                        borderRadius: `var(--ovio-radius-tile, 10px)`,
                        padding: "13px 14px",
                        cursor: "pointer",
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.borderColor = COLORS.borderStrong; e.currentTarget.style.backgroundColor = COLORS.surface2; }}
                      onMouseLeave={(e) => { e.currentTarget.style.borderColor = COLORS.border; e.currentTarget.style.backgroundColor = COLORS.surfaceWell; }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <span style={{
                          fontSize: 10.5, fontWeight: 560, color: COLORS.textSecondary,
                          backgroundColor: COLORS.surface, border: `1px solid var(--ovio-border, ${COLORS.border})`,
                          borderRadius: 5, padding: "2px 7px", maxWidth: 165, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                        }}>
                          {rec.projectName}{rec.folderName ? ` / ${rec.folderName}` : ""}
                        </span>
                        <span style={{ fontSize: 11, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>
                          {new Date(rec.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                        </span>
                      </div>

                      <div style={{ fontSize: 14, fontWeight: 620, color: COLORS.text, marginTop: 9, lineHeight: 1.3, letterSpacing: "-0.015em" }}>
                        {rec.label || "Untitled Recording"}
                      </div>

                      {snippet && (
                        <div style={{
                          fontSize: 12, color: COLORS.textSecondary, marginTop: 5, lineHeight: 1.45,
                          display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
                        }}>
                          {snippet}
                        </div>
                      )}

                      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 10, marginTop: 11 }}>
                        <div style={{ display: "flex", alignItems: "flex-end", gap: 2.5, height: 18 }}>
                          {bars.map((bh, bi) => (
                            <span key={bi} style={{
                              width: 2.5, height: bh, borderRadius: 1,
                              backgroundColor: rec.aiNotes ? COLORS.text : COLORS.textTertiary,
                              opacity: rec.aiNotes ? (bi % 2 === 0 ? 0.72 : 0.38) : 0.35,
                            }} />
                          ))}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11, color: COLORS.textSecondary, fontVariantNumeric: "tabular-nums" }}>
                          <span>{formatDurCompact(rec.duration)}</span>
                          <span style={{ color: COLORS.textTertiary }}>·</span>
                          <span>{lineCount} lines</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div style={{
        display: "flex", alignItems: "center", gap: 10, padding: "10px 18px",
        borderTop: `1px solid var(--ovio-border, ${COLORS.border})`, backgroundColor: COLORS.surfaceWell, overflowX: "auto",
      }}>
        <span style={{ fontSize: 10, fontWeight: 650, letterSpacing: "0.08em", textTransform: "uppercase", color: COLORS.textTertiary, flexShrink: 0 }}>
          Timeline
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flex: 1 }}>
          {dayGroups.map((g, i) => {
            const active = activeDayKey ? activeDayKey === g.key : i === 0;
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => jumpToDay(g.key)}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  border: `1px solid ${active ? COLORS.borderStrong : COLORS.border}`,
                  borderRadius: 6, padding: "4px 9px",
                  backgroundColor: active ? COLORS.surface : "transparent",
                  color: active ? COLORS.text : COLORS.textSecondary,
                  fontSize: 11, fontWeight: active ? 620 : 500, cursor: "pointer", whiteSpace: "nowrap",
                }}
              >
                {g.monthDay}
                <span style={{ color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>{g.items.length}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SessionsTable({ recordings, onSelectRecording }) {
  if (recordings.length === 0) {
    return (
      <div style={{
        backgroundColor: COLORS.surface, border: `1px solid var(--ovio-border, ${COLORS.border})`, borderRadius: `var(--ovio-radius-card, ${RADIUS.card}px)`,
        padding: "36px 24px", textAlign: "center", color: COLORS.textTertiary, fontSize: 13,
      }}>
        No recordings yet. Start a recording to populate your session ledger.
      </div>
    );
  }
  return (
    <div style={{
      backgroundColor: COLORS.surface,
      backgroundImage: COLORS.cardSheen,
      border: `1px solid var(--ovio-border, ${COLORS.border})`,
      borderRadius: `var(--ovio-radius-card, ${RADIUS.card}px)`,
      boxShadow: `var(--ovio-shadow-card, ${COLORS.cardShadow})`,
      overflow: "hidden",
    }}>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: FONT }}>
          <thead>
            <tr style={{ borderBottom: `1px solid var(--ovio-border, ${COLORS.border})`, backgroundColor: COLORS.surfaceWell }}>
              {["#", "Session", "Project / Folder", "Recorded", "Duration", "Transcript", "Summary"].map((h, i) => (
                <th key={h} style={{
                  textAlign: i >= 4 ? "right" : "left", padding: "11px 14px",
                  fontSize: 10.5, fontWeight: 650, textTransform: "uppercase", letterSpacing: "0.07em",
                  color: COLORS.textTertiary, whiteSpace: "nowrap",
                }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recordings.map((rec, i) => (
              <tr
                key={rec.id}
                onClick={() => onSelectRecording(rec.pid, rec.sid, rec)}
                style={{ borderBottom: i === recordings.length - 1 ? "none" : `1px solid var(--ovio-border, ${COLORS.border})`, cursor: "pointer" }}
                onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = COLORS.surface2; }}
                onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = "transparent"; }}
              >
                <td style={{ padding: "12px 14px", fontSize: 12, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>{i + 1}</td>
                <td style={{ padding: "12px 14px", fontSize: 13, fontWeight: 600, color: COLORS.text, maxWidth: 280, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {rec.label || "Untitled Recording"}
                </td>
                <td style={{ padding: "12px 14px", fontSize: 12, color: COLORS.textSecondary, whiteSpace: "nowrap" }}>
                  {rec.projectName}{rec.folderName ? ` / ${rec.folderName}` : ""}
                </td>
                <td style={{ padding: "12px 14px", fontSize: 12, color: COLORS.textTertiary, whiteSpace: "nowrap" }}>{formatDate(rec.createdAt)}</td>
                <td style={{ padding: "12px 14px", fontSize: 12, color: COLORS.text, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{formatDurCompact(rec.duration)}</td>
                <td style={{ padding: "12px 14px", fontSize: 12, color: COLORS.textSecondary, textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{rec.transcript?.length || 0} lines</td>
                <td style={{ padding: "12px 14px", fontSize: 12, fontWeight: rec.aiNotes ? 600 : 400, color: rec.aiNotes ? COLORS.text : COLORS.textTertiary, textAlign: "right", whiteSpace: "nowrap" }}>
                  {rec.aiNotes ? "Ready" : "Pending"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ProjectCard({
  project,
  index,
  onOpen,
  onRename,
  general = false,
  accent = "",
  cardBg = "",
  cardStyle = "surface",
  icon = "",
  showSparkline = true,
  showFooter = true,
  dragHandlers = {},
  onStyleProject,
}) {
  const visibleFolders = project.subs.slice(0, 3);
  const remainingFolders = project.subs.length - visibleFolders.length;
  const [renaming, setRenaming] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const renameInputRef = useRef(null);
  const canStyle = !general && typeof onStyleProject === "function";

  const projectRecs = useMemo(
    () => (general ? project.recs || [] : (project.subs || []).flatMap((s) => s.recs || [])),
    [general, project]
  );

  useEffect(() => {
    if (!renaming) return;
    renameInputRef.current?.focus();
    renameInputRef.current?.select();
  }, [renaming]);

  const beginRename = (event) => {
    event.stopPropagation();
    if (general || !onRename) return;
    setDraft(project.name || "");
    setRenaming(true);
  };

  const commitRename = () => {
    const clean = (draft || "").trim();
    setRenaming(false);
    if (!clean || clean === project.name) return;
    onRename?.(project.id, clean);
  };

  const bgColor = cardBg || (cardStyle === "minimal" ? "transparent" : COLORS.surface);
  const borderRule = accent
    ? `1px solid ${withAlpha(accent, 0.42)}`
    : cardStyle === "outlined"
      ? `1px solid ${COLORS.borderStrong}`
      : cardStyle === "minimal"
        ? `1px solid transparent`
        : `1px solid var(--ovio-border, ${COLORS.border})`;

  return (
    <div
      role="button"
      tabIndex={0}
      className="library-project-card"
      onClick={onOpen}
      onKeyDown={(event) => {
        if (renaming) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen?.();
        }
      }}
      style={{
        backgroundColor: bgColor,
        backgroundImage: cardStyle === "surface" && !cardBg ? COLORS.cardSheen : "none",
        border: borderRule,
        boxShadow: cardStyle === "surface" ? `var(--ovio-shadow-card, ${COLORS.cardShadow})` : "none",
        animation: `ovioLibraryEnter 320ms cubic-bezier(.16,1,.3,1) ${30 + index * 25}ms both`,
      }}
      {...dragHandlers}
    >
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "18px 18px 0" }}>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            if (canStyle) setStyleOpen((open) => !open);
          }}
          title={canStyle ? "Customize symbol and tint" : undefined}
          aria-label={canStyle ? `Customize ${project.name} card` : undefined}
          aria-expanded={canStyle ? styleOpen : undefined}
          style={{
            width: 42,
            height: 42,
            flexShrink: 0,
            borderRadius: `var(--ovio-radius-tile, 10px)`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: COLORS.surfaceWell,
            border: `1px solid var(--ovio-border, ${COLORS.border})`,
            color: COLORS.text,
            fontSize: 17,
            fontWeight: 620,
            letterSpacing: "-0.02em",
            padding: 0,
            fontFamily: FONT,
            cursor: canStyle ? "pointer" : "default",
          }}
        >
          {general ? <IconInbox size={18} /> : icon ? (
            <span style={{ fontSize: 16, lineHeight: 1 }}>{icon}</span>
          ) : (
            (project.name || "?").trim().charAt(0).toUpperCase()
          )}
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {showSparkline && <ProjectSparkline recordings={projectRecs} strokeColor={accent || COLORS.textSecondary} />}
          <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
            {!general && onRename && (
              <button
                type="button"
                className="library-project-edit"
                onClick={beginRename}
                title="Rename project"
                aria-label={`Rename ${project.name}`}
                style={{
                  width: 28, height: 28, display: "inline-flex", alignItems: "center", justifyContent: "center",
                  border: "1px solid transparent", borderRadius: 6, backgroundColor: "transparent",
                  color: COLORS.textTertiary, cursor: "pointer",
                }}
              >
                <IconEdit size={13} />
              </button>
            )}
            <IconArrowUpRight className="library-project-arrow" size={15} style={{ color: COLORS.textTertiary }} />
          </div>
        </div>
      </div>

      {styleOpen && canStyle && (
        <div
          onClick={(event) => event.stopPropagation()}
          style={{
            margin: "12px 16px 0", border: `1px solid var(--ovio-border, ${COLORS.border})`,
            borderRadius: 9, backgroundColor: COLORS.surface2, padding: 10,
            display: "flex", flexDirection: "column", gap: 9,
          }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(9, 1fr)", gap: 4 }}>
            {PROJECT_ICONS.map((glyph) => {
              const on = (icon || "") === glyph;
              return (
                <button
                  key={glyph || "letter"}
                  type="button"
                  onClick={() => onStyleProject(project.id, { icon: glyph })}
                  style={{
                    height: 26, borderRadius: 5, cursor: "pointer", fontSize: 12,
                    border: `1px solid ${on ? COLORS.text : "transparent"}`,
                    backgroundColor: on ? COLORS.surface : "transparent",
                    color: COLORS.text,
                  }}
                >
                  {glyph || (project.name || "?").trim().charAt(0).toUpperCase()}
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
            <span style={{ fontSize: 10.5, color: COLORS.textTertiary }}>Tint</span>
            <button
              type="button"
              onClick={() => onStyleProject(project.id, { color: "" })}
              style={{
                height: 22, padding: "0 7px", borderRadius: 5, cursor: "pointer",
                border: `1px ${accent ? "solid" : "dashed"} ${COLORS.borderStrong}`,
                backgroundColor: accent ? "transparent" : COLORS.surface,
                color: COLORS.textTertiary, fontSize: 9.5, fontFamily: FONT,
              }}
            >Auto</button>
            <label style={{
              position: "relative", width: 30, height: 22, borderRadius: 5, overflow: "hidden", cursor: "pointer",
              display: "block", border: `1px solid ${accent || COLORS.borderStrong}`, backgroundColor: accent || COLORS.surface,
            }}>
              <input
                type="color"
                value={accent || "#666666"}
                onChange={(event) => onStyleProject(project.id, { color: event.target.value })}
                aria-label="Project tint"
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer", border: "none", padding: 0 }}
              />
            </label>
          </div>
        </div>
      )}

      <div style={{ padding: "14px 18px 16px", flex: 1, display: "flex", flexDirection: "column" }}>
        {renaming ? (
          <input
            ref={renameInputRef}
            className="library-project-rename"
            value={draft}
            maxLength={60}
            aria-label="Project name"
            onChange={(event) => setDraft(event.target.value)}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === "Enter") { event.preventDefault(); commitRename(); }
              else if (event.key === "Escape") { setRenaming(false); setDraft(""); }
            }}
            onBlur={commitRename}
          />
        ) : (
          <div style={{
            color: COLORS.text, fontSize: 18, fontWeight: 620, letterSpacing: "-0.022em", lineHeight: 1.25,
            display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere",
          }}>
            {project.name}
          </div>
        )}
        <div style={{ color: COLORS.textTertiary, fontSize: 12.5, marginTop: 5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {general ? "Quick recordings inbox" : `${plural(project.subs.length, "folder")} · ${plural(project.total, "recording")}`}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: "auto", paddingTop: 14, minWidth: 0 }}>
          {general ? (
            <FolderTag label={plural(project.total, "unsorted recording")} />
          ) : visibleFolders.length > 0 ? (
            <>
              {visibleFolders.map((sub) => <FolderTag key={sub.id} label={sub.name} />)}
              {remainingFolders > 0 && <FolderTag label={`+${remainingFolders}`} />}
            </>
          ) : (
            <span style={{ color: COLORS.textTertiary, fontSize: 12 }}>No folders yet</span>
          )}
        </div>
      </div>

      {showFooter && (
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 40,
          padding: "0 18px", borderTop: `1px solid var(--ovio-border, ${COLORS.border})`,
          backgroundColor: COLORS.surfaceWell, color: COLORS.textTertiary,
          fontSize: 11.5, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap",
        }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, overflow: "hidden", textOverflow: "ellipsis" }}>
            <IconSignal size={13} />
            {formatLatest(project.latest)}
          </span>
          <span style={{ fontSize: 11.5, fontWeight: 580, color: COLORS.textSecondary }}>Open</span>
        </div>
      )}
    </div>
  );
}

function FolderTag({ label }) {
  return (
    <span style={{
      minWidth: 0, maxWidth: "min(160px, 100%)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
      borderRadius: 5, backgroundColor: COLORS.surface2, border: `1px solid var(--ovio-border, ${COLORS.border})`,
      color: COLORS.textSecondary, padding: "2px 8px", fontSize: 11, fontWeight: 540,
    }}>
      {label}
    </span>
  );
}

function Greeting({ onOpenRecorder, showGreeting = true, showSubtitle = true, header = "left", colors = {} }) {
  const name = useFirstName();
  const greeting = greetingFor(new Date().getHours());
  const centered = header === "center";
  const compact = header === "compact";
  const today = new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  return (
    <div style={{
      display: "flex",
      flexDirection: centered ? "column" : "row",
      alignItems: centered ? "center" : "flex-end",
      justifyContent: centered ? "center" : "space-between",
      textAlign: centered ? "center" : "left",
      flexWrap: "wrap",
      gap: centered ? 14 : 20,
      marginBottom: compact ? 8 : 12,
      animation: "ovioLibraryEnter 260ms ease-out both",
    }}>
      <div style={{ minWidth: 0 }}>
        <div style={{
          fontSize: 11, fontWeight: 620, letterSpacing: "0.09em", textTransform: "uppercase",
          color: colors.subtitle || COLORS.textTertiary, marginBottom: 6,
        }}>
          {today}
        </div>
        {showGreeting && (
          <h1 className="library-greeting-title" style={{
            margin: 0, color: colors.greeting || COLORS.text,
            fontSize: compact ? 26 : 32, fontWeight: 620, letterSpacing: "-0.03em", lineHeight: 1.12,
          }}>
            {greeting}{name ? `, ${name}` : ""}
          </h1>
        )}
        {showSubtitle && (
          <div style={{ color: colors.subtitle || COLORS.textSecondary, fontSize: 13.5, marginTop: compact ? 4 : 6, lineHeight: 1.5 }}>
            Your meetings, transcripts and AI notes — organized on this device.
          </div>
        )}
      </div>
      <span data-tour="record" style={{ display: "inline-flex" }}>
        <PrimaryButton
          onClick={onOpenRecorder}
          style={{
            padding: "10px 16px", fontSize: 13,
            ...(colors.record ? { backgroundColor: colors.record, color: inkOn(colors.record) } : null),
          }}
        >
          <IconMic size={14} /> New recording
        </PrimaryButton>
      </span>
    </div>
  );
}

const CURATED_QUESTIONS = [
  "What did I record this week?",
  "Summarize my latest recording",
  "What are my open action items?",
  "What decisions were made recently?",
];

const ASK_CATEGORIES = [
  { label: "Recap", questions: ["Summarize my latest recording", "What did I record this week?", "Recap everything from last month"] },
  { label: "Actions & decisions", questions: ["What are my open action items?", "What did I commit to?", "What decisions were made recently?", "List every deadline that came up"] },
  { label: "People & details", questions: ["Who was in my last meeting?", "Where did we discuss pricing?", "What numbers came up this week?", "What questions are still unanswered?"] },
  { label: "Ideas & themes", questions: ["What ideas did I capture?", "What themes keep coming up?", "What changed between my last two recordings?"] },
  { label: "Navigate Ovio", questions: ["Open Settings", "Go to Recorder", "Find my latest recording", "Open a project by name"] },
];

async function fetchAiKeys() {
  try {
    const plain = await window.settingsAPI?.getPlain?.();
    return {
      openrouterKeys: plain?.openrouterKeys || [],
      aiProvider: plain?.aiProvider || "cloud",
      openrouterModel: plain?.openrouterModel || "auto",
      localLlmModel: plain?.localLlmModel || "qwen3-8b",
      aiBehavior: plain?.aiBehavior || {},
    };
  } catch {
    return { openrouterKeys: [], aiProvider: "cloud", openrouterModel: "auto", localLlmModel: "qwen3-8b", aiBehavior: {} };
  }
}

function renderInline(text, sources, onCite, keyBase) {
  const parts = String(text).split(/(\*\*[^*]+\*\*|\[\d+\])/g);
  return parts.map((part, i) => {
    const key = `${keyBase}-${i}`;
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={key} style={{ fontWeight: 650, color: COLORS.text }}>{part.slice(2, -2)}</strong>;
    const cite = part.match(/^\[(\d+)\]$/);
    if (cite) {
      const src = sources.find((x) => x.n === Number(cite[1]));
      if (!src) return null;
      return (
        <button key={key} type="button" className="library-cite" title={`Open “${src.label}”`} onClick={() => onCite(src)} style={{ backgroundColor: COLORS.surface3, color: COLORS.textSecondary }}>
          {src.n}
        </button>
      );
    }
    return part;
  });
}

function AnswerBody({ text, sources, onCite }) {
  const lines = String(text || "").replace(/\r/g, "").split("\n");
  const blocks = [];
  let list = null;
  lines.forEach((raw, i) => {
    const line = raw.replace(/^#{1,6}\s+/, "");
    const bullet = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    if (bullet) {
      if (!list) { list = []; blocks.push({ type: "list", items: list }); }
      list.push(bullet[1]);
      return;
    }
    list = null;
    if (line.trim()) blocks.push({ type: "p", text: line, i });
  });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 9, color: COLORS.textSecondary, fontSize: 13.5, lineHeight: 1.62 }}>
      {blocks.map((block, bi) => block.type === "list" ? (
        <ul key={bi} style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4 }}>
          {block.items.map((item, ii) => <li key={ii}>{renderInline(item, sources, onCite, `${bi}-${ii}`)}</li>)}
        </ul>
      ) : (
        <p key={bi} style={{ margin: 0 }}>{renderInline(block.text, sources, onCite, `${bi}`)}</p>
      ))}
    </div>
  );
}

function AskPanel({ library, recordingCount, workspace, onOpenSearch, onOpenSource, onNavigate, accent = "", showChips = true }) {
  const [value, setValue] = useState("");
  const [answer, setAnswer] = useState(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const askId = useRef(0);

  const latestProject = library.filter((p) => !p.general && p.latest > 0).sort((a, b) => b.latest - a.latest)[0];
  const chips = recordingCount === 0
    ? []
    : [...CURATED_QUESTIONS, ...(latestProject ? [`Recap ${latestProject.name.length > 28 ? `${latestProject.name.slice(0, 28)}…` : latestProject.name}`] : [])];

  const ask = async (raw) => {
    const question = String(raw || "").trim();
    if (!question) return;
    const id = ++askId.current;
    setValue(question);
    const destination = resolveWorkspaceNavigation(question, workspace);
    if (destination) {
      setAnswer({ question, text: `Opening ${destination.label}${destination.detail ? ` in ${destination.detail}` : ""}…`, sources: [] });
      setTimeout(() => onNavigate?.(destination), 120);
      return;
    }
    if (recordingCount === 0) {
      setAnswer({ question, text: "Your library is empty right now. You can still say things like “open Settings” or “go to Recorder.”", sources: [] });
      return;
    }
    setAnswer({ question, loading: true, sources: [] });
    try {
      const keys = await fetchAiKeys();
      const res = await askLibrary(keys, question, collectRecordings(library), workspace.context);
      if (id !== askId.current) return;
      setAnswer({ question, text: res.text || "I couldn’t find an answer in your recordings.", sources: res.sources || [] });
    } catch (err) {
      if (id !== askId.current) return;
      setAnswer({ question, error: err?.message || "Couldn’t reach the AI. Check your keys in Settings.", sources: [] });
    }
  };

  const clear = () => { askId.current += 1; setAnswer(null); setValue(""); setHelpOpen(false); };
  const hasText = value.trim().length > 0;
  const bar = accent
    ? { backgroundColor: accent, border: `1px solid ${withAlpha(accent, 0.55)}` }
    : { backgroundColor: COLORS.surfaceWell, border: `1px solid var(--ovio-border-strong, ${COLORS.borderStrong})` };

  return (
    <div
      data-tour="ask"
      className="library-search-tray"
      style={{
        backgroundColor: COLORS.surface,
        backgroundImage: COLORS.cardSheen,
        border: `1px solid var(--ovio-border, ${COLORS.border})`,
        boxShadow: `var(--ovio-shadow-card, ${COLORS.cardShadow})`,
        animation: "ovioLibraryEnter 280ms ease-out 30ms both",
      }}
    >
      <form className="library-search-bar" onSubmit={(e) => { e.preventDefault(); ask(value); }} style={bar}>
        <span aria-hidden style={{
          width: 32, height: 32, flexShrink: 0, borderRadius: 7,
          display: "flex", alignItems: "center", justifyContent: "center",
          backgroundColor: COLORS.surface2, border: `1px solid var(--ovio-border, ${COLORS.border})`,
          color: COLORS.text,
        }}>
          <IconCommand size={14} />
        </span>
        <input
          className="library-ask-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Escape") clear(); }}
          placeholder="Ask across every recording, search notes, or jump anywhere…"
          aria-label="Ask about your library or navigate Ovio"
          style={{ color: accent ? inkOn(accent) : COLORS.text }}
        />
        {answer && (
          <button type="button" className="library-ask-ghost" onClick={clear} title="Clear (Esc)" aria-label="Clear question" style={{ color: COLORS.textTertiary }}>
            <IconClose size={14} />
          </button>
        )}
        <button
          type="submit"
          disabled={!hasText || answer?.loading}
          title="Ask (Enter)"
          aria-label="Ask"
          style={{
            width: 32, height: 32, flexShrink: 0, borderRadius: 7, border: "none",
            display: "flex", alignItems: "center", justifyContent: "center",
            cursor: hasText ? "pointer" : "default",
            backgroundColor: hasText ? CTA.bg : COLORS.surface2,
            color: hasText ? CTA.fg : COLORS.textTertiary,
          }}
        >
          <IconReturn size={14} />
        </button>
      </form>

      {!answer && showChips && chips.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7, minWidth: 0, alignItems: "center" }}>
            {chips.map((label) => (
              <button
                key={label}
                type="button"
                className="library-chip"
                title={label}
                onClick={() => ask(label)}
                style={{ backgroundColor: COLORS.surfaceWell, border: `1px solid var(--ovio-border, ${COLORS.border})`, color: COLORS.textSecondary }}
              >
                {label}
              </button>
            ))}
            <button
              type="button"
              className="library-chip"
              onClick={() => setHelpOpen((open) => !open)}
              style={{
                backgroundColor: helpOpen ? COLORS.surface2 : "transparent",
                border: `1px solid var(--ovio-border, ${COLORS.border})`,
                color: COLORS.textSecondary, display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 560,
              }}
            >
              <IconHelp size={12} /> What can I ask?
            </button>
          </div>

          {helpOpen && (
            <div style={{
              backgroundColor: COLORS.surfaceWell, border: `1px solid var(--ovio-border, ${COLORS.border})`,
              borderRadius: 10, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12,
            }}>
              <div style={{ fontSize: 12.5, color: COLORS.textSecondary, lineHeight: 1.55 }}>
                Ask in plain language. Ovio reads <strong style={{ color: COLORS.text, fontWeight: 600 }}>every recording</strong>, including transcripts, your notes and AI notes, then cites what it used.
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: 14 }}>
                {ASK_CATEGORIES.map((category) => (
                  <div key={category.label} style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: COLORS.textTertiary, marginBottom: 6 }}>
                      {category.label}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                      {category.questions.map((question) => (
                        <button
                          key={question}
                          type="button"
                          onClick={() => { setHelpOpen(false); ask(question); }}
                          style={{ border: "none", backgroundColor: "transparent", textAlign: "left", padding: "4px 0", cursor: "pointer", fontFamily: FONT, fontSize: 12, lineHeight: 1.45, color: COLORS.textSecondary }}
                        >
                          {question}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {answer && (
        <div className="library-answer" style={{ backgroundColor: COLORS.surfaceWell, border: `1px solid var(--ovio-border, ${COLORS.border})` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: COLORS.textTertiary, fontSize: 12, marginBottom: 10, minWidth: 0 }}>
            <IconCommand size={12} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 550 }}>{answer.question}</span>
          </div>
          {answer.loading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }} aria-live="polite">
              {[92, 76, 58].map((w) => <span key={w} className="library-skeleton" style={{ width: `${w}%`, backgroundColor: COLORS.surface2 }} />)}
              <span style={{ color: COLORS.textTertiary, fontSize: 12, marginTop: 4 }}>Reading across {plural(recordingCount, "recording")}…</span>
            </div>
          ) : answer.error ? (
            <div style={{ color: COLORS.red, fontSize: 13, lineHeight: 1.55 }}>{answer.error}</div>
          ) : (
            <div aria-live="polite">
              <AnswerBody text={answer.text} sources={answer.sources} onCite={onOpenSource} />
              {answer.sources.length > 0 && (
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid var(--ovio-border, ${COLORS.border})`, display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {answer.sources.slice(0, 6).map((src) => (
                    <button key={src.id} type="button" className="library-source" onClick={() => onOpenSource(src)} style={{ border: `1px solid var(--ovio-border, ${COLORS.border})`, color: COLORS.textSecondary }}>
                      <span style={{ color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>{src.n}</span>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{src.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {!answer.loading && (
            <button type="button" onClick={() => onOpenSearch?.(answer.question)} style={{ marginTop: 12, padding: 0, border: "none", backgroundColor: "transparent", color: COLORS.textTertiary, cursor: "pointer", fontSize: 12, fontWeight: 550 }}>
              Search exact matches instead
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function collectRecordings(library) {
  return library.flatMap((p) => (p.general
    ? p.recs.map((r) => ({ ...r, sid: GENERAL_SUB_ID, pid: GENERAL_PROJECT_ID, project: "General Folder", folder: "" }))
    : p.subs.flatMap((sub) => sub.recs.map((r) => ({ ...r, sid: sub.id, pid: p.id, project: p.name, folder: sub.name })))));
}

export default function Dashboard({
  projects,
  recordingsBySub,
  vaultBySub,
  onSelectRecording,
  onNavigateToProject,
  onRenameProject,
  onCreateProject,
  onReorderProjects,
  onStyleProject,
  onOpenRecorder,
  onOpenSearch,
  onNavigate,
}) {
  const { settings } = useSettings();
  const custom = normalizeCustomization(settings?.customization);
  const homeLook = homeLayout(custom.home.layout);
  const density = densityTokens(custom.shell.density);
  const gapPx = gridGapValue(custom.home.gridGap);
  const homeColors = custom.home.colors || {};

  const [creatingProject, setCreatingProject] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [dragProjectId, setDragProjectId] = useState(null);
  const [libraryMode, setLibraryMode] = useState(custom.home.defaultView || "cards");
  const [analyticsKind, setAnalyticsKind] = useState(null);

  useEffect(() => {
    setLibraryMode(custom.home.defaultView || "cards");
  }, [custom.home.defaultView]);

  const library = useMemo(
    () => projects
      .filter((project) => project.id !== GENERAL_PROJECT_ID)
      .map((project) => {
        const subs = (project.subprojects || []).map((subproject) => ({
          ...subproject,
          recs: byNewest(recordingsBySub[subproject.id]),
        }));
        const recordings = subs.flatMap((subproject) => subproject.recs);
        return {
          ...project,
          subs,
          total: recordings.length,
          latest: recordings.reduce((latest, recording) => Math.max(latest, recording.createdAt || 0), 0),
        };
      }),
    [projects, recordingsBySub]
  );

  const orderedLibrary = useMemo(() => orderProjects(library, custom.home.order), [library, custom.home.order]);

  const reorder = (targetId) => {
    const fromId = dragProjectId;
    setDragProjectId(null);
    if (!fromId || !targetId || fromId === targetId) return;
    const ids = orderedLibrary.map((p) => p.id);
    const from = ids.indexOf(fromId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(from, 1);
    ids.splice(to, 0, fromId);
    const rest = orderProjects(library, custom.home.order).map((p) => p.id).filter((id) => !ids.includes(id));
    onReorderProjects?.([...ids, ...rest]);
  };

  const generalRecordings = useMemo(() => byNewest(recordingsBySub[GENERAL_SUB_ID]), [recordingsBySub]);
  const generalProject = useMemo(
    () => ({ id: GENERAL_PROJECT_ID, name: "General Folder", subs: [], recs: generalRecordings, total: generalRecordings.length, latest: generalRecordings[0]?.createdAt || 0 }),
    [generalRecordings]
  );

  const askLibraryData = useMemo(
    () => [{ general: true, recs: generalRecordings, latest: generalProject.latest, name: "General Folder", subs: [] }, ...library],
    [library, generalRecordings, generalProject.latest]
  );

  const allFlatRecordings = useMemo(() => {
    const out = [];
    generalRecordings.forEach((r) => out.push({ ...r, pid: GENERAL_PROJECT_ID, sid: GENERAL_SUB_ID, projectName: "General Folder", folderName: "" }));
    library.forEach((p) => p.subs.forEach((s) => s.recs.forEach((r) => out.push({ ...r, pid: p.id, sid: s.id, projectName: p.name, folderName: s.name }))));
    return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [generalRecordings, library]);

  const recordingCount = allFlatRecordings.length;

  const kpi = useMemo(() => {
    const totalDuration = allFlatRecordings.reduce((s, r) => s + (r.duration || 0), 0);
    const totalLines = allFlatRecordings.reduce((s, r) => s + (r.transcript?.length || 0), 0);
    const withAi = allFlatRecordings.filter((r) => Boolean(r.aiNotes)).length;
    const weekAgo = startOfDay(new Date()).getTime() - 7 * DAY_MS;
    const thisWeek = allFlatRecordings.filter((r) => (r.createdAt || 0) >= weekAgo).length;
    const avgDuration = recordingCount > 0 ? Math.round(totalDuration / recordingCount) : 0;
    const aiPct = recordingCount > 0 ? Math.round((withAi / recordingCount) * 100) : 0;
    return { totalDuration, totalLines, withAi, thisWeek, avgDuration, aiPct };
  }, [allFlatRecordings, recordingCount]);

  const workspace = useMemo(
    () => ({ projects, recordingsBySub, vaultBySub, context: workspaceContext({ projects, vaultBySub }) }),
    [projects, recordingsBySub, vaultBySub]
  );

  const handleAskNavigation = (destination) => {
    if (destination.kind === "view") {
      if (destination.view === "recorder") onOpenRecorder();
      else onNavigate?.(destination.view);
      return;
    }
    if (destination.kind === "recording") {
      onSelectRecording(destination.pid, destination.sid, { id: destination.rid });
      return;
    }
    onNavigateToProject(destination.pid, destination.sid);
  };

  const commitNewProject = () => {
    const clean = newProjectName.trim();
    setNewProjectName("");
    setCreatingProject(false);
    if (clean) onCreateProject?.(clean);
  };

  const showActivity = custom.home.activityBand && recordingCount > 0 && (custom.home.cadenceChart || custom.home.recentSessions);
  const contentWidth = custom.home.maxWidth > 0 ? custom.home.maxWidth : homeLook.width;
  const statStyle = homeColors.stats ? { backgroundColor: homeColors.stats } : undefined;

  return (
    <>
      <style>{DASH_CSS}</style>
      <main
        className="library-page ovio-font-home"
        style={{
          flex: 1,
          overflowY: "auto",
          padding: `${density.padY}px ${density.padX}px 72px`,
          "--ovio-font-home": fontStack(custom.fonts.home),
          fontFamily: fontStack(custom.fonts.home),
          ...(homeColors.background ? { backgroundColor: homeColors.background } : null),
        }}
      >
        <div style={{ maxWidth: contentWidth, margin: "0 auto", display: "flex", flexDirection: "column", gap: density.gap }}>
          <Greeting
            onOpenRecorder={onOpenRecorder}
            header={homeLook.header}
            colors={homeColors}
            showGreeting={custom.home.greeting}
            showSubtitle={custom.home.subtitle}
          />

          {custom.home.ask && (
            <AskPanel
              library={askLibraryData}
              recordingCount={recordingCount}
              workspace={workspace}
              onOpenSearch={onOpenSearch}
              onOpenSource={(src) => onSelectRecording(src.pid, src.sid, { id: src.id })}
              onNavigate={handleAskNavigation}
              accent={homeColors.ask || ""}
              showChips={custom.home.askChips}
            />
          )}

          {custom.home.stats && (
            <div style={{ display: "flex", gap: gapPx, flexWrap: "wrap", animation: "ovioLibraryEnter 300ms ease-out 50ms both" }}>
              <StatTile label="Sessions" value={recordingCount} sub={recordingCount > 0 ? `${kpi.thisWeek} in last 7 days` : "Ready for your first take"} icon={<IconSession size={17} />} onClick={() => setAnalyticsKind("meetings")} style={statStyle} />
              <StatTile label="Recorded time" value={formatDurCompact(kpi.totalDuration)} sub={recordingCount > 0 ? `Avg ${formatDurCompact(kpi.avgDuration)} / session` : "Audio stays local"} icon={<IconClock size={17} />} onClick={() => setAnalyticsKind("duration")} style={statStyle} />
              <StatTile label="AI summaries" value={`${kpi.aiPct}%`} sub={recordingCount > 0 ? `${kpi.withAi} of ${recordingCount} summarized` : "Auto notes after recording"} icon={<IconNode size={17} />} onClick={() => setAnalyticsKind("ai")} style={statStyle} />
              <StatTile label="Transcript lines" value={kpi.totalLines.toLocaleString()} sub={`Across ${plural(library.length, "project")}`} icon={<IconDoc size={17} />} onClick={() => setAnalyticsKind("transcripts")} style={statStyle} />
            </div>
          )}

          {showActivity && (
            <div
              className="library-asymmetric-band"
              style={{
                gap: gapPx,
                gridTemplateColumns: custom.home.cadenceChart && custom.home.recentSessions ? "minmax(0, 1.35fr) minmax(0, 1fr)" : "1fr",
                animation: "ovioLibraryEnter 320ms ease-out 70ms both",
              }}
            >
              {custom.home.cadenceChart && (
                <CadenceChartCard recordings={allFlatRecordings} onOpenAnalytics={setAnalyticsKind} chartColor={homeColors.charts} />
              )}
              {custom.home.recentSessions && (
                <RecentSessionsCard recordings={allFlatRecordings} onSelectRecording={onSelectRecording} onOpenAnalytics={setAnalyticsKind} />
              )}
            </div>
          )}

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12, marginTop: 6 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
              <h2 style={{ margin: 0, color: homeColors.section || COLORS.text, fontSize: 19, fontWeight: 620, letterSpacing: "-0.02em" }}>
                {libraryMode === "cards" ? "Your projects" : libraryMode === "timeline" ? "Session timeline" : "All recordings"}
              </h2>
              {custom.home.stats && (
                <span style={{ color: homeColors.section || COLORS.textTertiary, fontSize: 12.5, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
                  {plural(library.length, "project")} · {plural(recordingCount, "recording")}
                </span>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {custom.home.viewSwitcher && (
                <div style={{ display: "inline-flex", backgroundColor: COLORS.surfaceWell, border: `1px solid var(--ovio-border, ${COLORS.border})`, borderRadius: `var(--ovio-radius-chip, 8px)`, padding: 2 }}>
                  {[
                    { id: "cards", label: "Cards", icon: IconGrid },
                    { id: "timeline", label: "Timeline", icon: IconTrend },
                    { id: "table", label: "Table", icon: IconRows },
                  ].map((m) => {
                    const Icon = m.icon;
                    const on = libraryMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setLibraryMode(m.id)}
                        style={{
                          display: "inline-flex", alignItems: "center", gap: 5,
                          border: "none", borderRadius: 6, padding: "5px 10px",
                          backgroundColor: on ? COLORS.surface : "transparent",
                          color: on ? COLORS.text : COLORS.textSecondary,
                          fontSize: 12, fontWeight: on ? 620 : 500, cursor: "pointer",
                        }}
                      >
                        <Icon size={13} />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {custom.home.newProject && (creatingProject ? (
                <input
                  className="library-new-input"
                  value={newProjectName}
                  maxLength={60}
                  placeholder="Project name"
                  aria-label="New project name"
                  autoFocus
                  onChange={(event) => setNewProjectName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") { event.preventDefault(); commitNewProject(); }
                    else if (event.key === "Escape") { setNewProjectName(""); setCreatingProject(false); }
                  }}
                  onBlur={commitNewProject}
                />
              ) : (
                <button type="button" className="library-new-cta" onClick={() => setCreatingProject(true)} style={{ color: COLORS.text }}>
                  <IconPlus size={13} /> New project
                </button>
              ))}
            </div>
          </div>

          <div data-tour="projects">
            {libraryMode === "timeline" ? (
              <ChronologicalTimeline recordings={allFlatRecordings} onSelectRecording={onSelectRecording} />
            ) : libraryMode === "table" ? (
              <SessionsTable recordings={allFlatRecordings} onSelectRecording={onSelectRecording} />
            ) : (
              custom.home.projectCards && (
                <div className={`library-project-grid is-${homeLook.cards}`} style={{ gap: gapPx }}>
                  {custom.home.generalCard && (
                    <ProjectCard
                      project={generalProject}
                      index={0}
                      accent={homeColors.cards || ""}
                      cardBg={homeColors.cardBg || ""}
                      cardStyle={custom.home.cardStyle}
                      showSparkline={custom.home.cardSparklines}
                      showFooter={custom.home.cardFooter}
                      general
                      onOpen={() => onNavigateToProject(GENERAL_PROJECT_ID, GENERAL_SUB_ID)}
                    />
                  )}
                  {orderedLibrary.map((project, index) => {
                    const look = custom.projects[project.id] || {};
                    return (
                      <ProjectCard
                        key={project.id}
                        project={project}
                        index={index + 1}
                        accent={look.color || homeColors.cards || ""}
                        cardBg={homeColors.cardBg || ""}
                        cardStyle={custom.home.cardStyle}
                        showSparkline={custom.home.cardSparklines}
                        showFooter={custom.home.cardFooter}
                        icon={look.icon || ""}
                        onRename={onRenameProject}
                        onOpen={() => onNavigateToProject(project.id, null)}
                        onStyleProject={onStyleProject}
                        dragHandlers={onReorderProjects ? {
                          draggable: true,
                          onDragStart: (event) => {
                            setDragProjectId(project.id);
                            try { event.dataTransfer.setData("text/plain", project.id); } catch {}
                            event.dataTransfer.effectAllowed = "move";
                          },
                          onDragOver: (event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move"; },
                          onDrop: (event) => { event.preventDefault(); reorder(project.id); },
                          onDragEnd: () => setDragProjectId(null),
                        } : {}}
                      />
                    );
                  })}
                </div>
              )
            )}
          </div>

          {library.length === 0 && generalRecordings.length === 0 && (
            <div style={{
              backgroundColor: COLORS.surface, border: `1px solid var(--ovio-border, ${COLORS.border})`, borderRadius: `var(--ovio-radius-panel, 13px)`,
              padding: "16px 18px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap",
            }}>
              <div style={{ fontSize: 13, color: COLORS.textSecondary }}>
                Create a project above, or jump straight into General Folder to capture your first recording.
              </div>
              <button
                type="button"
                onClick={onOpenRecorder}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6,
                  border: `1px solid var(--ovio-border-strong, ${COLORS.borderStrong})`, borderRadius: 7,
                  backgroundColor: COLORS.surfaceWell, color: COLORS.text,
                  fontSize: 12.5, fontWeight: 580, padding: "7px 12px", cursor: "pointer",
                }}
              >
                <IconFolder size={13} /> Open Recorder
              </button>
            </div>
          )}
        </div>
      </main>

      {analyticsKind && (
        <AnalyticsOverlay
          kind={analyticsKind}
          projects={projects}
          recordingsBySub={recordingsBySub}
          onClose={() => setAnalyticsKind(null)}
          onOpenMeeting={(pid, sid, rec) => {
            setAnalyticsKind(null);
            onSelectRecording(pid, sid, rec);
          }}
        />
      )}
    </>
  );
}
