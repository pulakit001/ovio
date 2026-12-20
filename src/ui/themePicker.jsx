import { IconCheck } from "./icons";
import { COLORS, FONT, THEME_LIST } from "./theme";

// Selected theme is distinguished through typography weight, underline bar,
// and an ink hairline — never a glowing colored border ring.
export function ThemeTile({ theme, active, onPick, compact = false }) {
  return (
    <button
      type="button"
      onClick={(event) => onPick(theme.id, event)}
      aria-label={`${theme.name} theme`}
      aria-pressed={active}
      style={{
        position: "relative",
        textAlign: "left",
        cursor: "pointer",
        fontFamily: FONT,
        border: `1px solid ${active ? theme.text : COLORS.border}`,
        backgroundColor: theme.bg,
        borderRadius: compact ? 8 : 9,
        padding: compact ? "7px 8px 6px" : "9px 10px 8px",
        transition: "transform 140ms cubic-bezier(.16,1,.3,1), border-color 140ms ease",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.transform = "translateY(-1px)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.transform = "translateY(0)"; }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: compact ? 5 : 7 }}>
        <span style={{ width: compact ? 8 : 9, height: compact ? 8 : 9, borderRadius: 2, backgroundColor: theme.accent }} />
        <span style={{ width: compact ? 8 : 9, height: compact ? 8 : 9, borderRadius: 2, backgroundColor: theme.text }} />
        <span style={{ width: compact ? 8 : 9, height: compact ? 8 : 9, borderRadius: 2, backgroundColor: theme.surface, boxShadow: `inset 0 0 0 1px ${theme.text}33` }} />
        {active && (
          <span style={{ marginLeft: "auto", color: theme.text, display: "inline-flex" }}>
            <IconCheck size={11} strokeWidth={2.2} />
          </span>
        )}
      </div>
      <div style={{ fontSize: compact ? 11 : 11.5, fontWeight: active ? 700 : 580, color: theme.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {theme.name}
      </div>
      <div style={{ fontSize: 9, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", color: theme.muted, marginTop: 2 }}>
        {theme.mode === "light" ? "Light" : "Dark"}
      </div>
    </button>
  );
}

export function ThemeGrid({ value, onPick, compact = false }) {
  const groups = ["Base", "Light skins", "Game skins"];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 10, width: "100%" }}>
      {groups.map((group) => (
        <div key={group}>
          <div style={{ fontSize: 10, fontWeight: 650, letterSpacing: "0.1em", textTransform: "uppercase", color: COLORS.textTertiary, marginBottom: 7 }}>
            {group}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${compact ? 92 : 104}px, 1fr))`, gap: 7 }}>
            {THEME_LIST.filter((t) => t.group === group).map((t) => (
              <ThemeTile key={t.id} theme={t} active={value === t.id} onPick={onPick} compact={compact} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
