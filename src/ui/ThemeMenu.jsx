import { useEffect, useMemo } from "react";
import { IconClose, IconType } from "./icons";
import { COLORS, FONT, THEME_LIST } from "./theme";
import { ThemeTile } from "./themePicker";
import { useSettings } from "../context/SettingsContext";
import { FONTS, normalizeCustomization } from "./customization";

const CSS = `
@keyframes ovioThemeMenuIn {
  from { opacity: 0; transform: translateY(-6px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.ovio-theme-menu::-webkit-scrollbar { width: 6px; }
.ovio-theme-menu::-webkit-scrollbar-thumb { background: var(--ovio-border-strong); border-radius: 2px; }
.ovio-theme-font-select {
  width: 100%;
  height: 32px;
  border-radius: 7px;
  border: 1px solid var(--ovio-border-strong);
  background: var(--ovio-surface2);
  color: var(--ovio-text);
  font-family: inherit;
  font-size: 12px;
  padding: 0 9px;
  outline: none;
  cursor: pointer;
}
`;

export default function ThemeMenu({ open, current, onPick, onClose }) {
  const { settings, update } = useSettings();
  const custom = normalizeCustomization(settings?.customization);
  const groups = useMemo(() => ([
    { key: "light", label: "Light themes", items: THEME_LIST.filter((t) => t.mode === "light") },
    { key: "dark", label: "Dark themes", items: THEME_LIST.filter((t) => t.mode === "dark") },
  ]), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const setFont = (slot, value) => {
    update({
      customization: {
        ...custom,
        fonts: { ...custom.fonts, [slot]: value },
      },
    }).catch(() => {});
  };

  return (
    <>
      <style>{CSS}</style>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 70 }} />
      <div
        role="dialog"
        aria-label="Choose a theme and font"
        style={{
          position: "absolute", top: 44, right: 0, zIndex: 80,
          width: 460, maxWidth: "calc(100vw - 36px)",
          backgroundColor: COLORS.surfaceRaised || COLORS.surface,
          fontFamily: FONT,
          border: `1px solid ${COLORS.borderStrong}`,
          borderRadius: `var(--ovio-radius-panel, 13px)`,
          boxShadow: COLORS.popoverShadow,
          padding: "16px 16px 15px",
          animation: "ovioThemeMenuIn 150ms ease-out both",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 4 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 650, color: COLORS.text, letterSpacing: "-0.015em" }}>Appearance & Typography</div>
            <div style={{ fontSize: 11.5, color: COLORS.textTertiary, marginTop: 2 }}>
              {THEME_LIST.length} contrast-calibrated skins and separate workspace typefaces.
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme picker"
            style={{
              border: "none", backgroundColor: "transparent", color: COLORS.textTertiary,
              cursor: "pointer", padding: 4, display: "flex", borderRadius: 6,
            }}
          >
            <IconClose size={15} />
          </button>
        </div>

        <div style={{
          marginTop: 12, padding: "11px 12px", borderRadius: 10,
          border: `1px solid ${COLORS.border}`, backgroundColor: COLORS.surfaceWell || COLORS.surface2,
        }}>
          <div style={{
            display: "flex", alignItems: "center", gap: 6, marginBottom: 8,
            fontSize: 10, fontWeight: 650, letterSpacing: "0.1em",
            textTransform: "uppercase", color: COLORS.textTertiary,
          }}>
            <IconType size={12} /> Typefaces
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 11, color: COLORS.textSecondary }}>Dashboard</span>
              <select
                className="ovio-theme-font-select"
                value={custom.fonts.home}
                onChange={(event) => setFont("home", event.target.value)}
                aria-label="Home font"
              >
                {FONTS.map((font) => (
                  <option key={font.id} value={font.id}>{font.label}</option>
                ))}
              </select>
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <span style={{ fontSize: 11, color: COLORS.textSecondary }}>Recorder & Notes</span>
              <select
                className="ovio-theme-font-select"
                value={custom.fonts.recorder}
                onChange={(event) => setFont("recorder", event.target.value)}
                aria-label="Record font"
              >
                {FONTS.map((font) => (
                  <option key={font.id} value={font.id}>{font.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div
          className="ovio-theme-menu"
          style={{ maxHeight: "min(46vh, 360px)", overflowY: "auto", paddingRight: 4, marginTop: 12 }}
        >
          {groups.map((group) => (
            <div key={group.key} style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
                <span style={{
                  fontSize: 10, fontWeight: 650, letterSpacing: "0.1em",
                  textTransform: "uppercase", color: COLORS.textTertiary,
                }}>{group.label}</span>
                <span style={{ fontSize: 10, color: COLORS.textTertiary, fontVariantNumeric: "tabular-nums" }}>{group.items.length}</span>
                <span style={{ flex: 1, height: 1, backgroundColor: COLORS.border }} />
              </div>
              <div style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(88px, 1fr))",
                gap: 7,
              }}>
                {group.items.map((theme) => (
                  <ThemeTile
                    key={theme.id}
                    theme={theme}
                    active={current === theme.id}
                    onPick={onPick}
                    compact
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
