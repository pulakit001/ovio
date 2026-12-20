import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { IconArrowRight, IconClose, IconCommand, IconReturn } from "./icons";
import { COLORS, FONT, RADIUS, TYPE, CTA, isLight } from "./theme";

// ============================================================================
// Ovio UI kit — architectural monochrome surfaces & custom line iconography.
// No colored icons, no colored active borders, zero pill capsules.
// ============================================================================

export function Eyebrow({ children, style }) {
  return (
    <div
      style={{
        fontSize: TYPE.eyebrow,
        fontWeight: 600,
        letterSpacing: "0.09em",
        textTransform: "uppercase",
        color: COLORS.textTertiary,
        fontFamily: FONT,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function PageHeader({ breadcrumb, title, subtitle, actions, delay = 0 }) {
  const crumbs = Array.isArray(breadcrumb) ? breadcrumb : breadcrumb ? [breadcrumb] : [];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: 24,
        marginBottom: 22,
        animation: `ovioFadeUp 300ms cubic-bezier(.22,1,.36,1) ${delay}ms both`,
      }}
    >
      <div style={{ minWidth: 0 }}>
        {crumbs.length > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 8 }}>
            {crumbs.map((c, i) => (
              <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                {i > 0 && <span style={{ color: COLORS.textTertiary, fontSize: 12 }}>/</span>}
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: i === crumbs.length - 1 ? 600 : 500,
                    color: i === crumbs.length - 1 ? COLORS.textSecondary : COLORS.textTertiary,
                  }}
                >
                  {c}
                </span>
              </span>
            ))}
          </div>
        )}
        <h1
          style={{
            margin: 0,
            fontSize: TYPE.display,
            fontWeight: 600,
            letterSpacing: "-0.032em",
            lineHeight: 1.1,
            color: COLORS.text,
          }}
        >
          {title}
        </h1>
        {subtitle && (
          <div style={{ fontSize: 13.5, color: COLORS.textSecondary, marginTop: 7, maxWidth: 640, lineHeight: 1.55 }}>
            {subtitle}
          </div>
        )}
      </div>
      {actions && <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>{actions}</div>}
    </div>
  );
}

export function Card({ children, style, hoverable = false, onClick, pad = 22 }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      onClick={onClick}
      onMouseEnter={hoverable ? () => setHover(true) : undefined}
      onMouseLeave={hoverable ? () => setHover(false) : undefined}
      style={{
        backgroundColor: COLORS.surface,
        backgroundImage: COLORS.cardSheen,
        border: `1px solid ${hover ? COLORS.borderStrong : COLORS.border}`,
        borderRadius: `var(--ovio-radius-card, ${RADIUS.card}px)`,
        boxShadow: `var(--ovio-shadow-card, ${COLORS.cardShadow})`,
        padding: pad,
        cursor: onClick ? "pointer" : "default",
        transition: "border-color 160ms ease, background-color 160ms ease",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function IconTile({ children, size = 40 }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: `var(--ovio-radius-tile, ${RADIUS.tile}px)`,
        backgroundColor: COLORS.surfaceWell,
        border: `1px solid ${COLORS.border}`,
        color: COLORS.text,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {children}
    </div>
  );
}

export function PrimaryButton({ children, onClick, full = false, style, disabled = false, trailing = null, type = "button" }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        width: full ? "100%" : "auto",
        border: "none",
        borderRadius: `var(--ovio-radius-chip, ${RADIUS.chip}px)`,
        backgroundColor: disabled ? COLORS.surface3 : hover ? CTA.bgHover : CTA.bg,
        color: disabled ? COLORS.textTertiary : CTA.fg,
        fontSize: 13,
        fontWeight: 600,
        letterSpacing: "-0.005em",
        padding: "9px 15px",
        cursor: disabled ? "default" : "pointer",
        fontFamily: FONT,
        opacity: disabled ? 0.6 : 1,
        transition: "background-color 150ms ease, opacity 150ms ease",
        ...style,
      }}
    >
      {children}
      {trailing}
    </button>
  );
}

export function GhostButton({ children, onClick, style, active = false, title, disabled = false, type = "button" }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
        backgroundColor: active ? COLORS.surface2 : hover ? COLORS.surface : "transparent",
        border: `1px solid ${hover || active ? COLORS.borderStrong : COLORS.border}`,
        borderRadius: `var(--ovio-radius-chip, ${RADIUS.chip}px)`,
        color: disabled ? COLORS.textTertiary : COLORS.text,
        fontSize: 13,
        fontWeight: active ? 600 : 520,
        padding: "8px 13px",
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.55 : 1,
        fontFamily: FONT,
        transition: "background-color 150ms ease, border-color 150ms ease, color 150ms ease",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function AiBar({ chips = [], placeholder = "Ask anything about your meetings", onSubmit, onExpand }) {
  const [value, setValue] = useState("");
  const submit = (text) => {
    const q = (text ?? value).trim();
    if (!q) return;
    onSubmit?.(q);
    setValue("");
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, width: "min(620px, 100%)" }}>
      {chips.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 6 }}>
          {chips.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={c.onClick}
              style={{
                backgroundColor: "transparent",
                border: `1px solid ${COLORS.border}`,
                color: COLORS.textSecondary,
                fontSize: 12,
                fontWeight: 500,
                borderRadius: `var(--ovio-radius-chip, ${RADIUS.chip}px)`,
                padding: "6px 11px",
                cursor: "pointer",
                fontFamily: FONT,
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => { e.preventDefault(); submit(); }}
        style={{
          display: "flex", alignItems: "center", gap: 10, width: "100%",
          backgroundColor: COLORS.surface,
          border: `1px solid ${COLORS.borderStrong}`,
          borderRadius: `var(--ovio-radius-panel, ${RADIUS.panel}px)`,
          padding: "8px 8px 8px 10px",
        }}
      >
        <button
          type="button"
          onClick={() => (onExpand ? onExpand() : submit())}
          title="Ask"
          style={{
            width: 34, height: 34, flexShrink: 0, borderRadius: 7, border: "none",
            backgroundColor: CTA.bg, color: CTA.fg,
            display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
          }}
        >
          <IconCommand size={15} />
        </button>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          style={{
            flex: 1, minWidth: 0, backgroundColor: "transparent", border: "none", outline: "none",
            color: COLORS.text, fontSize: 14, fontFamily: FONT, textAlign: "left",
          }}
        />
        <button
          type="submit"
          title="Send"
          style={{
            width: 34, height: 34, flexShrink: 0, borderRadius: 7,
            border: `1px solid ${COLORS.border}`, backgroundColor: "transparent",
            color: COLORS.textSecondary, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
          }}
        >
          <IconReturn size={14} />
        </button>
      </form>
    </div>
  );
}

// Split-well KPI tile: crisp typography left, neutral recessed monochrome icon well right.
export function StatTile({ label, value, sub, icon, onClick, style }) {
  const [hover, setHover] = useState(false);
  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } } : undefined}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        flex: "1 1 0",
        minWidth: 165,
        display: "flex",
        alignItems: "stretch",
        justifyContent: "space-between",
        gap: 14,
        backgroundColor: COLORS.surface,
        backgroundImage: COLORS.cardSheen,
        border: `1px solid ${hover && onClick ? COLORS.borderStrong : COLORS.border}`,
        borderRadius: `var(--ovio-radius-panel, ${RADIUS.panel}px)`,
        boxShadow: `var(--ovio-shadow-card, ${COLORS.cardShadow})`,
        padding: "16px 16px 16px 18px",
        cursor: onClick ? "pointer" : "default",
        transition: "border-color 160ms ease, background-color 160ms ease, transform 160ms cubic-bezier(.16,1,.3,1)",
        transform: hover && onClick ? "translateY(-1px)" : "none",
        ...style,
      }}
    >
      <div style={{ minWidth: 0, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ fontSize: 12, fontWeight: 540, color: COLORS.textSecondary, letterSpacing: "-0.005em" }}>
          {label}
        </div>
        <div
          style={{
            fontSize: 28,
            fontWeight: 620,
            letterSpacing: "-0.035em",
            lineHeight: 1.08,
            color: COLORS.text,
            marginTop: 10,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {value}
        </div>
        {sub && (
          <div style={{ fontSize: 11.5, color: COLORS.textTertiary, marginTop: 6, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {sub}
          </div>
        )}
      </div>
      {icon && (
        <div
          style={{
            width: 48,
            minHeight: 48,
            alignSelf: "stretch",
            borderRadius: `var(--ovio-radius-tile, ${RADIUS.tile}px)`,
            backgroundColor: COLORS.surfaceWell,
            border: `1px solid ${COLORS.border}`,
            color: hover ? COLORS.text : COLORS.textSecondary,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            transition: "color 150ms ease",
          }}
        >
          {icon}
        </div>
      )}
    </div>
  );
}

export function FeatureCard({ icon, eyebrow, title, meta, onClick, style }) {
  return (
    <Card hoverable onClick={onClick} pad={24} style={{ display: "flex", flexDirection: "column", gap: 16, ...style }}>
      <IconTile>{icon}</IconTile>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: "auto" }}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <div style={{ fontSize: TYPE.title, fontWeight: 550, letterSpacing: "-0.02em", color: COLORS.text }}>
          {title}
        </div>
        {meta && <div style={{ fontSize: 13, color: COLORS.textTertiary }}>{meta}</div>}
      </div>
    </Card>
  );
}

export function IconButton({ children, onClick, title, ariaLabel, size = 34, active = false, style }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={ariaLabel || title}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        width: size,
        height: size,
        borderRadius: `var(--ovio-radius-chip, ${RADIUS.chip}px)`,
        border: `1px solid ${hover || active ? COLORS.borderStrong : "transparent"}`,
        backgroundColor: active ? COLORS.surface2 : hover ? COLORS.surface : "transparent",
        color: active || hover ? COLORS.text : COLORS.textSecondary,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        cursor: "pointer",
        flexShrink: 0,
        transition: "background-color 150ms ease, border-color 150ms ease, color 150ms ease",
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function StatusTag({ label, tone = "neutral", style }) {
  const color = tone === "danger" ? COLORS.red : tone === "warning" ? COLORS.orange : tone === "strong" ? COLORS.text : COLORS.textSecondary;
  const bg = tone === "danger" ? `${COLORS.red}14` : tone === "warning" ? `${COLORS.orange}14` : COLORS.surface2;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        borderRadius: 5,
        border: `1px solid ${COLORS.border}`,
        backgroundColor: bg,
        color,
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: "0.01em",
        padding: "3px 8px",
        whiteSpace: "nowrap",
        lineHeight: 1.3,
        ...style,
      }}
    >
      {label}
    </span>
  );
}

export function ConfirmModal({ open, title, message, confirmLabel = "Delete", danger = true, onConfirm, onCancel }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onCancel?.();
      if (e.key === "Enter") onConfirm?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel, onConfirm]);

  if (!open) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={onCancel}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1400,
        backgroundColor: isLight() ? "rgba(18,24,19,0.36)" : "rgba(0,0,0,0.62)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20,
        animation: "ovioOverlayIn 150ms ease both",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 410,
          maxWidth: "100%",
          backgroundColor: COLORS.surface,
          border: `1px solid ${COLORS.borderStrong}`,
          borderRadius: `var(--ovio-radius-card, ${RADIUS.card}px)`,
          boxShadow: COLORS.popoverShadow,
          padding: "20px 20px 18px",
          fontFamily: FONT,
          animation: "ovioFadeUp 170ms cubic-bezier(.22,1,.36,1) both",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
          <div style={{ fontSize: 16, fontWeight: 620, letterSpacing: "-0.02em", color: COLORS.text }}>
            {title}
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            style={{ border: "none", backgroundColor: "transparent", color: COLORS.textTertiary, cursor: "pointer", padding: 3, display: "flex", borderRadius: 6 }}
          >
            <IconClose size={15} />
          </button>
        </div>
        {message && (
          <div style={{ fontSize: 13, lineHeight: 1.55, color: COLORS.textSecondary, marginTop: 8 }}>
            {message}
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
          <GhostButton onClick={onCancel} style={{ padding: "8px 14px" }}>
            Cancel
          </GhostButton>
          <button
            type="button"
            onClick={onConfirm}
            style={{
              border: "none",
              borderRadius: `var(--ovio-radius-chip, ${RADIUS.chip}px)`,
              padding: "8px 15px",
              backgroundColor: danger ? COLORS.red : CTA.bg,
              color: danger ? "#FFFFFF" : CTA.fg,
              fontFamily: FONT,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export { IconArrowRight as ArrowRight, isLight };
