import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import {
  IconArrowLeft,
  IconCalendar,
  IconChevronLeft,
  IconChevronRight,
  IconClock,
  IconClose,
  IconDoc,
  IconExpand,
  IconFolder,
  IconNode,
  IconNote,
  IconPulse,
  IconSession,
  IconTrend,
} from "../ui/icons";
import { COLORS as T, FONT as FONT_T, RADIUS, isLight } from "../ui/theme";
import { StatTile } from "../ui/kit";

const COLORS = T;
const FONT = FONT_T;
const IS_MAC = typeof window !== "undefined" && window.electronAPI?.platform === "darwin";
const IS_WIN = typeof window !== "undefined" && window.electronAPI?.platform === "win32";

// Calm monochrome tonal ladder for analytics series (no neon colored icons/borders)
const DEPT_COLORS_DARK = ["#E6E9EE", "#C2C8D1", "#9FA7B3", "#7F8794", "#626A76", "#4B525D", "#393F48", "#2B3038"];
const DEPT_COLORS_LIGHT = ["#182119", "#343E35", "#515C52", "#6F7970", "#8D968E", "#AAB2AB", "#C4CBC5", "#DCE1DC"];
const deptColors = () => (isLight() ? DEPT_COLORS_LIGHT : DEPT_COLORS_DARK);

const ANIM_CSS = `
@keyframes ovioDashIn { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
@keyframes ovioBarGrow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes ovioCellIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes ovioSlideTop { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: translateY(0); } }
`;

const DAY_MS = 86400000;

function fmtHrMin(mins) {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}
function fmtDur(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m${s > 0 ? ` ${s}s` : ""}`;
  return `${s}s`;
}
function fmtDate(ts, opts) {
  return new Date(ts).toLocaleDateString([], opts || { month: "short", day: "numeric" });
}
function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function flattenRecordings(projects, recordingsBySub) {
  const out = [];
  projects.forEach((p) =>
    (p.subprojects || []).forEach((s) => {
      (recordingsBySub[s.id] || []).forEach((r) =>
        out.push({ ...r, projectId: p.id, projectName: p.name, subId: s.id, subName: s.name })
      );
    })
  );
  return out.sort((a, b) => b.createdAt - a.createdAt);
}

export function deptSeries(projects, recordingsBySub) {
  const depts = [];
  projects.forEach((proj) => {
    const subRecs = [];
    let totalDur = 0;
    let totalLines = 0;
    let aiCount = 0;
    let noteCount = 0;
    (proj.subprojects || []).forEach((sub) => {
      (recordingsBySub[sub.id] || []).forEach((r) => {
        subRecs.push({ ...r, subprojectName: sub.name });
        totalDur += r.duration || 0;
        totalLines += r.transcript?.length || 0;
        if (r.aiNotes) aiCount++;
        noteCount += r.notes?.length || 0;
      });
    });
    depts.push({
      id: proj.id,
      name: proj.name,
      subprojects: proj.subprojects || [],
      recordings: subRecs,
      totalDuration: totalDur,
      totalLines,
      aiCount,
      noteCount,
      meetingCount: subRecs.length,
    });
  });
  return depts.sort((a, b) => b.meetingCount - a.meetingCount);
}

function dayCounts(recordings, daysBack) {
  const end = startOfDay(new Date());
  const map = new Map();
  recordings.forEach((r) => {
    const idx = Math.floor((startOfDay(new Date(r.createdAt)) - end) / DAY_MS + daysBack - 1 + 1);
    if (idx >= 0 && idx < daysBack) map.set(idx, (map.get(idx) || 0) + 1);
  });
  return Array.from({ length: daysBack }, (_, i) => map.get(i) || 0);
}

function monthSeries(recordings, monthsBack) {
  const now = new Date();
  const out = [];
  for (let m = monthsBack - 1; m >= 0; m--) {
    const start = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - m + 1, 1);
    const count = recordings.filter((r) => r.createdAt >= start.getTime() && r.createdAt < end.getTime()).length;
    out.push({ label: start.toLocaleDateString([], { month: "short" }), value: count });
  }
  return out;
}

function yearGrid(recordings, now = new Date()) {
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const first = new Date(end.getTime() - 364 * DAY_MS);
  first.setHours(0, 0, 0, 0);
  const gridStart = new Date(first.getTime() - first.getDay() * DAY_MS);
  const days = Math.floor((end - gridStart) / DAY_MS) + 1;
  const cols = Math.ceil(days / 7);
  const counts = new Map();
  recordings.forEach((r) => {
    const d = startOfDay(new Date(r.createdAt));
    const idx = Math.floor((d - gridStart) / DAY_MS);
    if (idx >= 0 && idx < days) counts.set(idx, (counts.get(idx) || 0) + 1);
  });
  const cells = [];
  let total = 0;
  for (let c = 0; c < cols; c++) {
    const col = [];
    for (let r = 0; r < 7; r++) {
      const idx = c * 7 + r;
      const date = new Date(gridStart.getTime() + idx * DAY_MS);
      const count = idx < days ? counts.get(idx) || 0 : 0;
      total += count;
      col.push({ idx, date, count, inYear: idx < days });
    }
    cells.push(col);
  }
  const max = Math.max(1, ...counts.values());
  const monthLabels = cells
    .map((col) => {
      const d = col[0].date;
      if (d.getDate() <= 7) {
        return { colStart: col[0].date.getTime(), label: col[0].date.toLocaleDateString([], { month: "short" }) };
      }
      return null;
    })
    .filter(Boolean);
  let busiest = null;
  counts.forEach((v, k) => {
    if (!busiest || v > busiest.count) busiest = { count: v, date: new Date(gridStart.getTime() + k * DAY_MS) };
  });
  return { cells, cols, max, total, gridStart, days, monthLabels, busiest, end };
}

function useCountUp(target, dur = 700) {
  const [v, setV] = useState(0);
  const ref = useRef(0);
  useEffect(() => {
    const from = ref.current;
    const to = target;
    if (to === from) { setV(to); return; }
    const t0 = performance.now();
    let timer;
    const step = () => {
      const p = Math.min((performance.now() - t0) / dur, 1);
      const e = 1 - Math.pow(1 - p, 3);
      const cur = from + (to - from) * e;
      setV(Math.round(cur));
      ref.current = cur;
      timer = p < 1 ? setTimeout(step, 16) : setTimeout(() => setV(to), 0);
    };
    timer = setTimeout(step, 16);
    return () => clearTimeout(timer);
  }, [target, dur]);
  return v;
}

function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setM(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return m;
}

export function AnimatedNumber({ value, format, className, dur }) {
  const v = useCountUp(value, dur);
  return <span className={className} style={{ fontVariantNumeric: "tabular-nums" }}>{format ? format(v) : v.toLocaleString()}</span>;
}

const stagger = (i) => ({ animation: `ovioDashIn 380ms cubic-bezier(.22,1,.36,1) both`, animationDelay: `${i * 50}ms` });

export function ChartBars({ items, height = 120, unit = "", color, valueFormat, showValues, onItemClick, animKey, labelHeight }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...items.map((i) => i.value));
  const bar = (i, it) => (typeof color === "function" ? color(i, it) : color || COLORS.text);
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: height + (labelHeight || 18) + 6, width: "100%", position: "relative", paddingTop: 22 }}>
      {items.map((it, i) => (
        <div key={`${animKey}-${i}`} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, height: "100%", position: "relative" }}
          onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
          {hover === i && (
            <div style={{
              position: "absolute", bottom: `calc(${Math.max((it.value / max) * height, 2)}px + 26px)`, left: "50%", transform: "translateX(-50%)",
              background: COLORS.chartTooltipBg, color: COLORS.chartTooltipFg, fontSize: 10.5, fontWeight: 600, whiteSpace: "nowrap",
              padding: "4px 8px", borderRadius: 6, pointerEvents: "none", zIndex: 20,
              boxShadow: "0 4px 12px rgba(0,0,0,0.22)",
            }}>
              {it.label}: {valueFormat ? valueFormat(it.value) : it.value}{unit}
            </div>
          )}
          <div style={{ position: "relative", width: "100%", maxWidth: 34, height, justifyContent: "flex-end", display: "flex" }}>
            {(showValues && it.value > 0) && (
              <span style={{ position: "absolute", top: height - Math.max((it.value / max) * height, 2) - 16, width: "100%", textAlign: "center", fontSize: 9.5, fontWeight: 600, color: COLORS.textSecondary, fontVariantNumeric: "tabular-nums" }}>
                {it.value}
              </span>
            )}
            <div onClick={onItemClick ? () => onItemClick(it) : undefined}
              style={{
                width: "100%", height: Math.max((it.value / max) * height, it.value > 0 ? 2 : 1),
                background: bar(i, it), borderRadius: 5,
                transformOrigin: "bottom", animation: `ovioBarGrow 480ms cubic-bezier(.22,1,.36,1) both`,
                animationDelay: `${i * 28}ms`,
                opacity: hover === null ? 1 : (hover === i ? 1 : 0.45),
                transition: "opacity 180ms ease",
                cursor: onItemClick ? "pointer" : "default",
              }} />
          </div>
          <span style={{ fontSize: 9.5, color: COLORS.textTertiary, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", lineHeight: 1.2, minHeight: 12 }}>{it.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Donut({ segments, size = 132, centerLabel, centerValue }) {
  const mounted = useMounted();
  const r = size / 2 - 8;
  const c = 2 * Math.PI * r;
  const total = Math.max(1, segments.reduce((s, x) => s + (x.value || 0), 0));
  let acc = 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={COLORS.border} strokeWidth="9" />
          {segments.filter((s) => s.value > 0).map((s, i) => {
            const len = (s.value / total) * c;
            const off = acc;
            acc += len;
            return (
              <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth="9"
                strokeLinecap="butt" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={mounted ? -off : c}
                style={{ transition: "stroke-dashoffset 850ms cubic-bezier(.22,1,.36,1)", transitionDelay: `${i * 60}ms` }} />
            );
          })}
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: COLORS.text, fontVariantNumeric: "tabular-nums" }}>{centerValue ?? total}</div>
          {centerLabel && <div style={{ fontSize: 9.5, color: COLORS.textTertiary }}>{centerLabel}</div>}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {segments.map((s, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 11.5, color: COLORS.textSecondary }}>
            <span style={{ width: 9, height: 9, borderRadius: 3, background: s.color, flexShrink: 0 }} />
            <span style={{ maxWidth: 130, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.label}</span>
            <span style={{ fontWeight: 600, color: COLORS.text, fontVariantNumeric: "tabular-nums" }}>{s.value}</span>
            <span style={{ color: COLORS.textTertiary, fontSize: 10.5 }}>{Math.round((s.value / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function YearHeatmap({ recordings, now }) {
  const [hover, setHover] = useState(null);
  const grid = useMemo(() => yearGrid(recordings, now), [recordings, now]);
  const cell = 13, gap = 3;
  const tone = (count) => {
    if (count === 0) return { background: COLORS.surface2 };
    const ratio = count / Math.max(1, grid.max);
    return { background: COLORS.text, opacity: 0.24 + ratio * 0.72 };
  };
  return (
    <div>
      <div style={{ display: "flex", gap: 4, alignItems: "center", fontSize: 11.5, color: COLORS.textSecondary, marginBottom: 12, flexWrap: "wrap" }}>
        <span>{grid.total} meeting{grid.total === 1 ? "" : "s"} in the last year</span>
        {grid.busiest && (
          <span style={{ color: COLORS.textTertiary }}>
            · busiest: {fmtDate(grid.busiest.date, { weekday: "short", month: "short", day: "numeric" })} ({grid.busiest.count})
          </span>
        )}
        <div style={{ flex: 1 }} />
        <span style={{ color: COLORS.textTertiary, fontSize: 10.5 }}>less</span>
        {[0, 0.35, 0.7, 1].map((op, i) => (
          <span key={i} style={{ width: cell - 3, height: cell - 3, borderRadius: 2, background: op === 0 ? COLORS.surface2 : COLORS.text, opacity: op === 0 ? 1 : op }} />
        ))}
        <span style={{ color: COLORS.textTertiary, fontSize: 10.5 }}>more</span>
      </div>

      <div style={{ display: "flex", gap: 14 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: gap, marginTop: 14 }}>
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
            <span key={i} style={{ height: cell, fontSize: 8.5, color: COLORS.textTertiary, lineHeight: `${cell}px` }}>{d}</span>
          ))}
        </div>
        <div style={{ flex: 1, overflowX: "auto", position: "relative" }}>
          <div style={{ display: "flex", height: 14, marginBottom: gap, position: "relative" }}>
            {grid.monthLabels.map((ml, i) => (
              <span key={i} style={{
                position: "absolute", left: `${(ml.colStart - grid.gridStart) / DAY_MS / 7 * (cell + gap)}px`,
                fontSize: 9.5, color: COLORS.textTertiary, whiteSpace: "nowrap",
              }}>{ml.label}</span>
            ))}
          </div>
          <div style={{ display: "flex", gap }}>
            {grid.cells.map((col, c) => (
              <div key={c} style={{ display: "flex", flexDirection: "column", gap, animation: `ovioCellIn 300ms ease both`, animationDelay: `${c * 10}ms` }}>
                {col.map((day, r) => {
                  const key = `${c}-${r}`;
                  const active = hover === key;
                  return (
                    <div key={key}
                      onMouseEnter={() => setHover(key)}
                      onMouseLeave={() => setHover(null)}
                      title={day.count > 0 ? `${fmtDate(day.date, { month: "short", day: "numeric", year: "numeric" })} — ${day.count} meeting${day.count === 1 ? "" : "s"}` : fmtDate(day.date, { month: "short", day: "numeric" })}
                      style={{
                        width: cell, height: cell, borderRadius: 3,
                        ...tone(day.count),
                        outline: active ? `1.5px solid ${COLORS.text}` : (c === grid.cols - 1 ? `1px solid ${COLORS.borderStrong}` : "none"),
                        opacity: day.inYear ? (day.count > 0 ? tone(day.count).opacity : 1) : 0.22,
                        cursor: "default",
                      }} />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function SectionCard({ title, icon, subtitle, delay = 0, children, action, style }) {
  return (
    <div style={{
      ...stagger(delay),
      backgroundColor: COLORS.surface,
      backgroundImage: COLORS.cardSheen,
      border: `1px solid ${COLORS.border}`,
      borderRadius: RADIUS.card,
      boxShadow: COLORS.cardShadow,
      padding: "20px 22px",
      ...style,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        {icon}
        <span style={{ fontSize: 13.5, fontWeight: 620, color: COLORS.text, letterSpacing: "-0.01em" }}>{title}</span>
        {subtitle && <span style={{ fontSize: 11.5, color: COLORS.textTertiary }}>{subtitle}</span>}
        <div style={{ flex: 1 }} />
        {action}
      </div>
      {children}
    </div>
  );
}

function MiniStat({ label, value, sub, icon, accent }) {
  return <StatTile label={label} value={value} sub={sub} icon={icon} accent={accent} />;
}

function MeetingRow({ rec, onSelect, deptLabel }) {
  return (
    <div onClick={onSelect ? () => onSelect(rec) : undefined}
      style={{
        display: "flex", alignItems: "center", gap: 12, padding: "11px 14px",
        background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: RADIUS.tile,
        cursor: onSelect ? "pointer" : "default", transition: "border-color 150ms ease, background 150ms ease",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = COLORS.borderStrong; e.currentTarget.style.background = COLORS.surface2; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = COLORS.border; e.currentTarget.style.background = COLORS.surface; }}>
      <div style={{ width: 32, height: 32, borderRadius: 7, backgroundColor: COLORS.surfaceWell, border: `1px solid ${COLORS.border}`, color: COLORS.textSecondary, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <IconSession size={14} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: COLORS.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{rec.label}</div>
        <div style={{ fontSize: 11, color: COLORS.textTertiary, marginTop: 2, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span>{fmtDate(rec.createdAt, { month: "short", day: "numeric", year: "numeric" })}</span>
          {deptLabel && <span style={{ backgroundColor: COLORS.surface2, borderRadius: 4, padding: "1px 6px" }}>{deptLabel}</span>}
        </div>
      </div>
      <div style={{ display: "flex", gap: 10, fontSize: 11.5, color: COLORS.textSecondary, alignItems: "center", fontVariantNumeric: "tabular-nums" }}>
        <span style={{ display: "flex", alignItems: "center", gap: 4 }}><IconClock size={11} /> {fmtDur(rec.duration || 0)}</span>
        <span style={{ color: COLORS.textTertiary }}>{rec.transcript?.length || 0} lines</span>
        {(rec.notes || []).length > 0 && <span style={{ display: "flex", alignItems: "center", gap: 2, color: COLORS.textTertiary }}><IconNote size={10} /> {(rec.notes || []).length}</span>}
        {rec.aiNotes && (
          <span style={{ fontSize: 10.5, fontWeight: 600, color: COLORS.text, padding: "2px 6px", borderRadius: 4, backgroundColor: COLORS.surface2, border: `1px solid ${COLORS.border}` }}>
            Notes
          </span>
        )}
      </div>
    </div>
  );
}

function EmptyState({ text }) {
  return (
    <div style={{ background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: 14, padding: "40px 20px", textAlign: "center", color: COLORS.textTertiary, fontSize: 13 }}>
      {text}
    </div>
  );
}

export default function AnalyticsOverlay({ kind, deptId, projects, recordingsBySub, onClose, onOpenMeeting }) {
  const recordings = useMemo(() => flattenRecordings(projects, recordingsBySub), [projects, recordingsBySub]);
  const depts = useMemo(() => deptSeries(projects, recordingsBySub), [projects, recordingsBySub]);
  const dept = kind === "department" ? depts.find((d) => d.id === deptId) || null : null;

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const totalDur = recordings.reduce((s, r) => s + (r.duration || 0), 0);
  const totalLines = recordings.reduce((s, r) => s + (r.transcript?.length || 0), 0);
  const withAI = recordings.filter((r) => r.aiNotes).length;
  const daily90 = useMemo(() => dayCounts(recordings, 90), [recordings]);
  const monthly = useMemo(() => monthSeries(recordings, 12), [recordings]);
  const longest = useMemo(
    () => recordings.slice().sort((a, b) => (b.duration || 0) - (a.duration || 0)).slice(0, 8).filter((r) => (r.duration || 0) > 0),
    [recordings]
  );
  const topTalkers = useMemo(
    () => recordings.slice().sort((a, b) => (b.transcript?.length || 0) - (a.transcript?.length || 0)).slice(0, 8).filter((r) => (r.transcript?.length || 0) > 0),
    [recordings]
  );

  const openMeeting = useCallback((rec) => {
    const proj = projects.find((p) => (p.subprojects || []).some((s) => (recordingsBySub[s.id] || []).some((r) => r.id === rec.id)));
    const sub = proj?.subprojects.find((s) => (recordingsBySub[s.id] || []).some((r) => r.id === rec.id));
    if (proj && sub && onOpenMeeting) onOpenMeeting(proj.id, sub.id, rec);
  }, [projects, recordingsBySub, onOpenMeeting]);

  const title = {
    meetings: "All Sessions",
    duration: "Recorded Time",
    ai: "AI Coverage",
    transcripts: "Transcript Lines",
    year: "Year in Review",
    departments: "Projects Breakdown",
    department: dept?.name || "Project",
  }[kind];

  const subtitle = {
    meetings: `${recordings.length} recording${recordings.length === 1 ? "" : "s"} · every session in one view`,
    duration: "Every minute logged across your workspace",
    ai: `${withAI} of ${recordings.length} sessions covered by AI notes`,
    transcripts: `${totalLines.toLocaleString()} transcript lines captured`,
    year: "Everything captured across the last 12 months",
    departments: "Full breakdown for every project",
    department: `All activity inside ${dept?.name || "this project"}`,
  }[kind];

  if (!kind) return null;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 700, background: COLORS.windowBg, display: "flex", flexDirection: "column", fontFamily: FONT }}>
      <style>{ANIM_CSS}</style>

      <div style={{
        height: 54, minHeight: 54, display: "flex", alignItems: "center", gap: 12,
        padding: `0 ${IS_WIN ? 148 : 20}px 0 ${IS_MAC ? 82 : 20}px`,
        borderBottom: `1px solid ${COLORS.border}`, background: COLORS.surface,
        WebkitAppRegion: "drag",
        animation: "ovioSlideTop 260ms ease both",
      }}>
        <button onClick={onClose} title="Back to dashboard"
          style={{
            WebkitAppRegion: "no-drag",
            display: "flex", alignItems: "center", gap: 5, border: `1px solid ${COLORS.borderStrong}`,
            background: "transparent", color: COLORS.textSecondary, fontSize: 12, fontWeight: 600,
            borderRadius: 8, padding: "6px 11px", cursor: "pointer", fontFamily: FONT,
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = COLORS.surface2; e.currentTarget.style.color = COLORS.text; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = COLORS.textSecondary; }}>
          <IconArrowLeft size={13} /> Back
        </button>
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <div style={{ fontSize: 14.5, fontWeight: 650, color: COLORS.text, letterSpacing: "-0.015em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</div>
          <div style={{ fontSize: 11, color: COLORS.textTertiary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{subtitle}</div>
        </div>
        <div style={{ flex: 1 }} />
        <button onClick={onClose} title="Close (Esc)" aria-label="Close analytics"
          style={{ WebkitAppRegion: "no-drag", display: "flex", alignItems: "center", justifyContent: "center", width: 32, height: 32, border: `1px solid ${COLORS.border}`, background: COLORS.surface, color: COLORS.textSecondary, borderRadius: 8, cursor: "pointer" }}
          onMouseEnter={(e) => { e.currentTarget.style.background = COLORS.surface2; e.currentTarget.style.color = COLORS.text; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = COLORS.surface; e.currentTarget.style.color = COLORS.textSecondary; }}>
          <IconClose size={15} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "24px 32px 60px" }}>
        {recordings.length === 0 ? (
          <EmptyState text="No recordings yet — record your first meeting and this analysis will come alive." />
        ) : (
          <div style={{ maxWidth: 1100, margin: "0 auto", display: "flex", flexDirection: "column", gap: 18 }}>
            {kind === "meetings" && <MeetingsView recordings={recordings} depts={depts} daily90={daily90} total={recordings.length} monthly={monthly} openMeeting={openMeeting} />}
            {kind === "duration" && <DurationView recordings={recordings} depts={depts} totalDur={totalDur} longest={longest} openMeeting={openMeeting} />}
            {kind === "ai" && <AIView recordings={recordings} depts={depts} withAI={withAI} total={recordings.length} openMeeting={openMeeting} />}
            {kind === "transcripts" && <TranscriptsView recordings={recordings} depts={depts} totalLines={totalLines} topTalkers={topTalkers} openMeeting={openMeeting} />}
            {kind === "year" && <YearView recordings={recordings} depts={depts} monthly={monthly} />}
            {kind === "departments" && <DepartmentsView depts={depts} recordingsBySub={recordingsBySub} openMeeting={openMeeting} />}
            {kind === "department" && dept && <DepartmentView dept={dept} openMeeting={openMeeting} />}
          </div>
        )}
      </div>
    </div>
  );
}

function MeetingsView({ recordings, depts, daily90, total, monthly, openMeeting }) {
  const capturedDays = new Set(recordings.map((r) => startOfDay(new Date(r.createdAt)).toDateString())).size;
  const perDept = depts.filter((d) => d.meetingCount > 0);
  const thisWeek = recordings.filter((r) => r.createdAt >= startOfDay(new Date()).getTime() - 7 * DAY_MS).length;
  const busiestDayIdx = daily90.indexOf(Math.max(...daily90));
  return (
    <>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <MiniStat icon={<IconPulse size={16} />} label="Total Sessions" value={<AnimatedNumber value={total} />} sub="all recordings" />
        <MiniStat icon={<IconCalendar size={16} />} label="This Week" value={<AnimatedNumber value={thisWeek} />} sub="last 7 days" />
        <MiniStat icon={<IconFolder size={16} />} label="Projects" value={<AnimatedNumber value={depts.length} />} sub="active folders" />
        <MiniStat icon={<IconCalendar size={16} />} label="Active Days" value={<AnimatedNumber value={capturedDays} />} sub="days with recordings" />
      </div>

      <SectionCard title="Sessions per day" subtitle="last 90 days" delay={2} icon={<IconTrend size={15} />}
        action={busiestDayIdx >= 0 ? <span style={{ fontSize: 11, color: COLORS.textTertiary }}>busiest: {daily90[busiestDayIdx]} on {fmtDate(new Date(Date.now() - (89 - busiestDayIdx) * DAY_MS), { weekday: "short", month: "short", day: "numeric" })}</span> : null}
      >
        <ChartBars items={daily90.map((v, i) => ({ label: i === 89 ? "today" : fmtDate(new Date(Date.now() - (89 - i) * DAY_MS), { weekday: "short" }), value: v }))}
          height={120} color={(i) => (i === 89 ? COLORS.text : COLORS.surface3)} showValues={false} animKey="m90" />
      </SectionCard>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <SectionCard title="By project" delay={3} icon={<IconFolder size={15} />} subtitle={perDept.length > 0 ? "share of sessions" : ""}
          action={<span style={{ fontSize: 11, color: COLORS.textTertiary }}>{perDept.length} project{perDept.length === 1 ? "" : "s"}</span>}
        >
          {perDept.length > 0 ? (
            <Donut segments={perDept.map((d, i) => ({ label: d.name, value: d.meetingCount, color: deptColors()[i % 8] }))}
              size={140} centerValue={total} centerLabel="sessions" />
          ) : <div style={{ color: COLORS.textTertiary, fontSize: 12 }}>No per-project data yet.</div>}
        </SectionCard>

        <SectionCard title="Monthly trend" subtitle="last 12 months" delay={4} icon={<IconCalendar size={15} />}>
          <ChartBars items={monthly.map((m) => ({ label: m.label, value: m.value }))} height={116} color={COLORS.text} animKey="m12" />
        </SectionCard>
      </div>

      <SectionCard title="All recordings" subtitle="newest first" delay={5} icon={<IconSession size={15} />}
        action={<span style={{ fontSize: 11, color: COLORS.textTertiary }}>Click to open</span>}>
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {recordings.map((r) => (
            <MeetingRow key={r.id} rec={r} onSelect={openMeeting} deptLabel={r.projectName} />
          ))}
        </div>
      </SectionCard>
    </>
  );
}

function DurationView({ recordings, depts, totalDur, longest, openMeeting }) {
  const avg = recordings.length > 0 ? Math.round(totalDur / recordings.length) : 0;
  const deptBars = depts.filter((d) => d.totalDuration > 0).sort((a, b) => b.totalDuration - a.totalDuration)
    .map((d, i) => ({ label: d.name, value: Math.round(d.totalDuration / 60), color: deptColors()[i % 8] }));
  const dailyBars = useMemo(() => {
    const end = startOfDay(new Date());
    return Array.from({ length: 30 }, (_, i) => {
      const dayStart = new Date(end.getTime() - (29 - i) * DAY_MS);
      const s = recordings.filter((r) => r.createdAt >= dayStart.getTime() && r.createdAt < dayStart.getTime() + DAY_MS)
        .reduce((a, r) => a + (r.duration || 0), 0);
      return { label: fmtDate(dayStart, { weekday: "short" }), value: Math.round(s / 60) };
    });
  }, [recordings]);
  return (
    <>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <MiniStat icon={<IconClock size={16} />} label="Total Time" value={fmtHrMin(Math.round(totalDur / 60))} sub="logged" />
        <MiniStat icon={<IconClock size={16} />} label="Average" value={fmtDur(avg)} sub="per session" />
        <MiniStat icon={<IconPulse size={16} />} label="Longest" value={longest[0] ? fmtDur(longest[0].duration) : "—"} sub={longest[0]?.label || "no data"} />
        <MiniStat icon={<IconCalendar size={16} />} label="Active Days" value={<AnimatedNumber value={new Set(recordings.map((r) => startOfDay(new Date(r.createdAt)).toDateString())).size} />} sub="recorded days" />
      </div>

      <SectionCard title="Duration by project" subtitle="minutes logged" delay={2} icon={<IconFolder size={15} />}
        action={<span style={{ fontSize: 11, color: COLORS.textTertiary }}>{deptBars.length} project{deptBars.length === 1 ? "" : "s"}</span>}>
        {deptBars.length > 0 ? (
          <ChartBars items={deptBars} height={120} showValues unit="m" valueFormat={(v) => fmtHrMin(v)} color={(i) => deptColors()[i % 8]} animKey="ddep" />
        ) : <div style={{ color: COLORS.textTertiary, fontSize: 12 }}>No durations recorded yet.</div>}
      </SectionCard>

      <SectionCard title="Minutes per day" subtitle="last 30 days" delay={3} icon={<IconTrend size={15} />}>
        <ChartBars items={dailyBars} height={110} showValues unit="m" color={(i) => (i === 29 ? COLORS.text : COLORS.surface3)} animKey="d30" />
      </SectionCard>

      {longest.length > 0 && (
        <SectionCard title="Longest sessions" subtitle="top by duration" delay={4} icon={<IconClock size={15} />}>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {longest.map((r) => <MeetingRow key={r.id} rec={r} onSelect={openMeeting} deptLabel={r.projectName} />)}
          </div>
        </SectionCard>
      )}
    </>
  );
}

function AIView({ recordings, depts, withAI, total, openMeeting }) {
  const coverage = depts.filter((d) => d.meetingCount > 0).map((d, i) => ({
    label: d.name,
    done: d.aiCount,
    total: d.meetingCount,
    color: deptColors()[i % 8],
  }));
  const without = recordings.filter((r) => !r.aiNotes);
  const withList = recordings.filter((r) => r.aiNotes);
  return (
    <>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <MiniStat icon={<IconNode size={16} />} label="Summarized" value={<AnimatedNumber value={withAI} />} sub="sessions with AI notes" />
        <MiniStat icon={<IconPulse size={16} />} label="Coverage" value={`${total > 0 ? Math.round((withAI / total) * 100) : 0}%`} sub="of all sessions" />
        <MiniStat icon={<IconDoc size={16} />} label="Pending" value={<AnimatedNumber value={without.length} />} sub="without summary yet" />
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <SectionCard title="Coverage ratio" delay={2} icon={<IconNode size={15} />}>
          <Donut
            segments={[
              { label: "With AI notes", value: withAI, color: COLORS.text },
              { label: "Without", value: total - withAI, color: COLORS.borderStrong },
            ]}
            size={140} centerValue={`${total > 0 ? Math.round((withAI / total) * 100) : 0}%`} centerLabel="covered" />
        </SectionCard>

        <SectionCard title="Coverage by project" delay={3} icon={<IconFolder size={15} />} subtitle="summarized / total">
          <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
            {coverage.map((d, i) => (
              <div key={i} style={{ width: "100%" }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: COLORS.textSecondary, marginBottom: 5 }}>
                  <span>{d.label}</span>
                  <span style={{ fontWeight: 600, color: COLORS.text, fontVariantNumeric: "tabular-nums" }}>{d.done}/{d.total}</span>
                </div>
                <div style={{ height: 6, background: COLORS.surface2, borderRadius: 2, overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${d.total > 0 ? (d.done / d.total) * 100 : 0}%`, background: d.color, borderRadius: 2, animation: "ovioBarGrow 520ms cubic-bezier(.22,1,.36,1) both", transformOrigin: "left" }} />
                </div>
              </div>
            ))}
            {coverage.length === 0 && <div style={{ color: COLORS.textTertiary, fontSize: 12 }}>No data yet.</div>}
          </div>
        </SectionCard>
      </div>

      {withList.length > 0 && (
        <SectionCard title="Sessions with AI notes" subtitle="generated" delay={4} icon={<IconNode size={15} />}>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {withList.map((r) => <MeetingRow key={r.id} rec={r} onSelect={openMeeting} deptLabel={r.projectName} />)}
          </div>
        </SectionCard>
      )}
      {without.length > 0 && (
        <SectionCard title="Without AI summary" subtitle="open in recorder to generate" delay={5} icon={<IconPulse size={15} />}>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {without.map((r) => <MeetingRow key={r.id} rec={r} onSelect={openMeeting} deptLabel={r.projectName} />)}
          </div>
        </SectionCard>
      )}
    </>
  );
}

function TranscriptsView({ recordings, depts, totalLines, topTalkers, openMeeting }) {
  const avg = recordings.length > 0 ? Math.round(totalLines / recordings.length) : 0;
  const captured = recordings.filter((r) => r.transcript?.length).length;
  const deptBars = depts.filter((d) => d.totalLines > 0).sort((a, b) => b.totalLines - a.totalLines)
    .map((d, i) => ({ label: d.name, value: d.totalLines, color: deptColors()[i % 8] }));
  return (
    <>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <MiniStat icon={<IconDoc size={16} />} label="Total Lines" value={<AnimatedNumber value={totalLines} />} sub="captured" />
        <MiniStat icon={<IconPulse size={16} />} label="Average" value={<AnimatedNumber value={avg} />} sub="lines per session" />
        <MiniStat icon={<IconDoc size={16} />} label="Transcribed" value={<AnimatedNumber value={captured} />} sub="sessions with transcript" />
      </div>

      <SectionCard title="Lines by project" subtitle="all projects" delay={2} icon={<IconFolder size={15} />}
        action={<span style={{ fontSize: 11, color: COLORS.textTertiary }}>{deptBars.length} project{deptBars.length === 1 ? "" : "s"}</span>}>
        {deptBars.length > 0 ? (
          <ChartBars items={deptBars} height={120} showValues color={(i) => deptColors()[i % 8]} animKey="tdep" />
        ) : <div style={{ color: COLORS.textTertiary, fontSize: 12 }}>No transcript data yet.</div>}
      </SectionCard>

      {topTalkers.length > 0 && (
        <SectionCard title="Most transcribed sessions" subtitle="top by line count" delay={3} icon={<IconTrend size={15} />}>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {topTalkers.map((r) => <MeetingRow key={r.id} rec={r} onSelect={openMeeting} deptLabel={r.projectName} />)}
          </div>
        </SectionCard>
      )}
    </>
  );
}

function YearView({ recordings, depts, monthly }) {
  const daily = useMemo(() => {
    const end = startOfDay(new Date());
    const out = [];
    let acc = 0;
    for (let i = 29; i >= 0; i--) {
      const dayStart = new Date(end.getTime() - i * DAY_MS);
      const c = recordings.filter((r) => r.createdAt >= dayStart.getTime() && r.createdAt < dayStart.getTime() + DAY_MS).length;
      acc += c;
      out.push({ label: fmtDate(dayStart, { weekday: "short" }), value: c });
    }
    return { bars: out, last30: acc };
  }, [recordings]);
  const activeDept = depts.slice(0, 5).filter((d) => d.meetingCount > 0);
  return (
    <>
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <MiniStat icon={<IconCalendar size={16} />} label="This Month" value={<AnimatedNumber value={monthly[monthly.length - 1]?.value || 0} />} sub="sessions" />
        <MiniStat icon={<IconPulse size={16} />} label="Last 30 Days" value={<AnimatedNumber value={daily.last30} />} sub="sessions" />
        <MiniStat icon={<IconCalendar size={16} />} label="Year Total" value={<AnimatedNumber value={yearGrid(recordings).total} />} sub="last 12 months" />
      </div>

      <SectionCard title="Year activity heatmap" subtitle="one cell = one day" delay={2} icon={<IconCalendar size={15} />}>
        <YearHeatmap recordings={recordings} />
      </SectionCard>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
        <SectionCard title="By month" subtitle="last 12 months" delay={3} icon={<IconTrend size={15} />}>
          <ChartBars items={monthly} height={120} showValues animKey="y12" color={(i, it) => (it.value > 0 ? COLORS.text : COLORS.surface3)} />
        </SectionCard>
        {activeDept.length > 0 && (
          <SectionCard title="Top projects" subtitle="by sessions" delay={4} icon={<IconFolder size={15} />}>
            <Donut segments={activeDept.map((d, i) => ({ label: d.name, value: d.meetingCount, color: deptColors()[i % 8] }))} size={132} centerValue={yearGrid(recordings).total} centerLabel="sessions" />
          </SectionCard>
        )}
      </div>
    </>
  );
}

function DepartmentsView({ depts, recordingsBySub, openMeeting }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {depts.length === 0 && <EmptyState text="No projects yet. Create one from the recorder view." />}
      {depts.map((d, di) => (
        <SectionCard key={d.id} delay={di} title={d.name} icon={<IconFolder size={15} />}
          subtitle={`${d.meetingCount} session${d.meetingCount === 1 ? "" : "s"} · ${fmtHrMin(Math.round(d.totalDuration / 60))} · ${d.totalLines} lines · ${d.aiCount} AI`}>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
            <MiniStat label="Sessions" value={<AnimatedNumber value={d.meetingCount} />} />
            <MiniStat label="Duration" value={fmtHrMin(Math.round(d.totalDuration / 60))} />
            <MiniStat label="Transcript" value={<AnimatedNumber value={d.totalLines} />} sub="lines" />
            <MiniStat label="AI Coverage" value={`${d.meetingCount > 0 ? Math.round((d.aiCount / d.meetingCount) * 100) : 0}%`} />
          </div>
          {d.subprojects.map((sub) => {
            const recs = (recordingsBySub[sub.id] || []).slice().sort((a, b) => b.createdAt - a.createdAt);
            if (recs.length === 0) return null;
            return (
              <div key={sub.id} style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 11, fontWeight: 650, color: COLORS.textTertiary, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}>
                  {sub.name} · {recs.length} recording{recs.length === 1 ? "" : "s"}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {recs.map((r) => <MeetingRow key={r.id} rec={r} onSelect={openMeeting} />)}
                </div>
              </div>
            );
          })}
          {d.subprojects.filter((s) => (recordingsBySub[s.id] || []).length === 0).length === d.subprojects.length && (
            <div style={{ color: COLORS.textTertiary, fontSize: 12 }}>No recordings in this project yet.</div>
          )}
        </SectionCard>
      ))}
    </div>
  );
}

function DepartmentView({ dept, openMeeting }) {
  const daily = useMemo(() => dayCounts(dept.recordings, 90), [dept]);
  const perSub = (dept.subprojects || []).map((s) => {
    const recs = (dept.recordings || []).filter((r) => r.subId === s.id);
    return {
      ...s,
      recs,
      dur: recs.reduce((a, r) => a + (r.duration || 0), 0),
      lines: recs.reduce((a, r) => a + (r.transcript?.length || 0), 0),
      total: recs.length,
    };
  }).filter((s) => s.recs.length > 0);
  return (
    <>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <MiniStat icon={<IconCalendar size={15} />} label="Sessions" value={<AnimatedNumber value={dept.meetingCount} />} sub={`${(dept.subprojects || []).length} folders`} />
        <MiniStat icon={<IconClock size={15} />} label="Duration" value={fmtHrMin(Math.round(dept.totalDuration / 60))} sub="logged" />
        <MiniStat icon={<IconDoc size={15} />} label="Transcript" value={<AnimatedNumber value={dept.totalLines} />} sub="lines" />
        <MiniStat icon={<IconNode size={15} />} label="AI Coverage" value={`${dept.meetingCount > 0 ? Math.round((dept.aiCount / dept.meetingCount) * 100) : 0}%`} sub={`${dept.aiCount}/${dept.meetingCount} sessions`} />
      </div>

      <SectionCard title="Activity" subtitle="sessions per day · last 90 days" delay={2} icon={<IconTrend size={15} />}>
        <ChartBars items={daily.map((v, i) => ({ label: i === 89 ? "today" : fmtDate(new Date(Date.now() - (89 - i) * DAY_MS), { weekday: "short" }), value: v }))}
          height={110} color={(i) => (i === 89 ? COLORS.text : COLORS.surface3)} animKey={`d${dept.id}`} />
      </SectionCard>

      {perSub.map((s, i) => (
        <SectionCard key={s.id} delay={3 + i} title={s.name} icon={<IconSession size={14} />}
          subtitle={`${s.total} recording${s.total === 1 ? "" : "s"} · ${fmtHrMin(Math.round(s.dur / 60))} · ${s.lines} lines`}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {s.recs.map((r) => <MeetingRow key={r.id} rec={r} onSelect={openMeeting} />)}
          </div>
        </SectionCard>
      ))}
      {perSub.length === 0 && <EmptyState text="No recordings in any folder here yet." />}
    </>
  );
}

export function WeekStrip({ recordings, onOpen }) {
  const [offset, setOffset] = useState(0);
  const MIN_OFFSET = -52;
  const weekDays = useMemo(() => {
    const end = startOfDay(new Date());
    const weekStart = new Date(end.getTime() - (end.getDay()) * DAY_MS + offset * 7 * DAY_MS);
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(weekStart.getTime() + i * DAY_MS);
      const next = new Date(day.getTime() + DAY_MS);
      const count = recordings.filter((r) => r.createdAt >= day.getTime() && r.createdAt < next.getTime()).length;
      return {
        label: i === 0 ? "Sun" : i === 6 ? "Sat" : day.toLocaleDateString([], { weekday: "short" }).slice(0, 2),
        fullLabel: day.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }),
        value: count,
        color: count > 0 ? COLORS.text : COLORS.border,
        highlight: offset === 0 && i === new Date().getDay(),
      };
    });
  }, [recordings, offset]);
  const weekCount = weekDays.reduce((s, d) => s + d.value, 0);
  const range = useMemo(() => {
    const a = weekDays[0]?.fullLabel.split(", ")[1] || weekDays[0]?.fullLabel;
    const b = weekDays[6]?.fullLabel.split(", ")[1] || weekDays[6]?.fullLabel;
    return `${a} – ${b}`;
  }, [weekDays]);

  return (
    <div style={{ flex: 1, minWidth: 260, background: COLORS.surface, border: `1px solid ${COLORS.border}`, borderRadius: 12, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <IconCalendar size={13} />
        <span style={{ fontSize: 12, fontWeight: 600, color: COLORS.textSecondary }}>Sessions</span>
        <span style={{ fontSize: 11.5, color: COLORS.text, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{range}</span>
        <span style={{ fontSize: 10.5, backgroundColor: COLORS.surface2, color: weekCount > 0 ? COLORS.text : COLORS.textTertiary, fontWeight: 600, borderRadius: 4, padding: "1px 6px" }}>
          {weekCount}
        </span>
        <div style={{ flex: 1 }} />
        <button onClick={() => setOffset((o) => Math.min(o + 1, 0))} disabled={offset >= 0} title="Next week"
          style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 22, height: 22, border: `1px solid ${COLORS.borderStrong}`, backgroundColor: "transparent", color: offset >= 0 ? COLORS.border : COLORS.textSecondary, borderRadius: 5, cursor: offset >= 0 ? "default" : "pointer", fontFamily: FONT }}>
          <IconChevronRight size={13} />
        </button>
        <button onClick={() => setOffset((o) => Math.max(o - 1, MIN_OFFSET))} disabled={offset <= MIN_OFFSET} title="Previous week"
          style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 22, height: 22, border: `1px solid ${COLORS.borderStrong}`, backgroundColor: "transparent", color: offset <= MIN_OFFSET ? COLORS.border : COLORS.textSecondary, borderRadius: 5, cursor: offset <= MIN_OFFSET ? "default" : "pointer", fontFamily: FONT }}>
          <IconChevronLeft size={13} />
        </button>
        <button onClick={onOpen} title="Full year view"
          style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 22, height: 22, border: `1px solid ${COLORS.borderStrong}`, backgroundColor: COLORS.surface2, color: COLORS.text, borderRadius: 5, cursor: "pointer", fontFamily: FONT }}>
          <IconExpand size={12} />
        </button>
      </div>
      <div key={offset} style={{ display: "flex", alignItems: "flex-end", gap: 5, cursor: "pointer", paddingTop: 2 }} onClick={onOpen}>
        {weekDays.map((d, i) => (
          <div key={`${offset}-${i}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
            <div style={{ height: 54, display: "flex", alignItems: "flex-end", width: "100%" }}>
              <div style={{
                width: "100%", maxWidth: 24, height: `${Math.max((d.value / Math.max(1, ...weekDays.map((x) => x.value))) * 48, 0)}px`,
                minHeight: d.value > 0 ? 3 : 1, background: d.color, borderRadius: 4, margin: "0 auto",
                transformOrigin: "bottom", animation: "ovioBarGrow 420ms cubic-bezier(.22,1,.36,1) both", animationDelay: `${i * 45}ms`,
              }} />
            </div>
            <span style={{ fontSize: 9, color: d.highlight ? COLORS.text : COLORS.textTertiary, fontWeight: d.highlight ? 700 : 400 }}>
              {d.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
