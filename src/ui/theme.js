// Ovio theme system — architectural surfaces, single intelligence accent,
// derived contrast across every base mode and custom skin.
//
// COLORS is a live object: applyTheme() mutates it in place so every inline
// style that reads COLORS re-resolves on the next render. CSS variables
// (--ovio-*) mirror the active palette for CSS rule blocks and hover states.

export const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "InterVar", "Segoe UI Variable Text", "Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif';

export const MONO_FONT =
  '"SF Mono", ui-monospace, "Cascadia Code", Menlo, Monaco, Consolas, monospace';

// ---- The one accent. A restrained signal green, used for intelligence + progress. ----
const LIME = {
  dark: {
    accent: "#A7F078",
    accentBright: "#D5FF47",
    accentInk: "#0B1208",
    accentSoft: "rgba(167,240,120,0.13)",
  },
  light: {
    accent: "#2E7428",
    accentBright: "#245F20",
    accentInk: "#FFFFFF",
    accentSoft: "rgba(46,116,40,0.11)",
  },
};

function hexRgb(hex) {
  const h = String(hex).replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbHex({ r, g, b }) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
  return `#${c(r)}${c(g)}${c(b)}`;
}

// Blend a into b. t = 0 keeps a, t = 1 returns b.
function mix(a, b, t) {
  const x = hexRgb(a);
  const y = hexRgb(b);
  return rgbHex({
    r: x.r + (y.r - x.r) * t,
    g: x.g + (y.g - x.g) * t,
    b: x.b + (y.b - x.b) * t,
  });
}

function alpha(hex, a) {
  const { r, g, b } = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// Readable ink for anything drawn on an accent fill.
function accentInk(hex) {
  const { r, g, b } = hexRgb(hex);
  const lin = (channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return l > 0.42 ? "#0A0F02" : "#FFFFFF";
}

function buildDerivedSurfaceTokens({ mode, bg, sidebarBg, surface, surface2, text, accent }) {
  const light = mode === "light";
  return {
    surfaceRaised: light ? "#FFFFFF" : mix(surface, text, 0.04),
    surfaceWell: light ? mix(bg, text, 0.045) : mix(bg, text, 0.04),
    sidebarGlow: `linear-gradient(168deg, ${alpha(accent, light ? 0.045 : 0.07)} 0%, ${alpha(text, light ? 0.015 : 0.025)} 28%, ${sidebarBg} 64%)`,
    navActiveBg: light
      ? `linear-gradient(90deg, ${surface} 0%, ${mix(surface, accent, 0.07)} 100%)`
      : `linear-gradient(90deg, ${alpha(text, 0.06)} 0%, ${alpha(accent, 0.14)} 100%)`,
    cardSheen: light
      ? `linear-gradient(180deg, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 42%)`
      : `linear-gradient(180deg, ${alpha(text, 0.032)} 0%, ${alpha(text, 0)} 44%)`,
    cardShadow: light
      ? "0 1px 2px rgba(16,24,20,0.04), 0 8px 22px -14px rgba(16,24,20,0.08)"
      : "0 1px 0 rgba(255,255,255,0.03) inset, 0 14px 32px -16px rgba(0,0,0,0.55)",
    popoverShadow: light
      ? "0 18px 46px -12px rgba(16,24,20,0.18), 0 2px 6px rgba(16,24,20,0.05)"
      : "0 22px 54px -12px rgba(0,0,0,0.72)",
    chartStroke: accent,
    chartMuted: alpha(text, light ? 0.24 : 0.24),
    chartGrid: alpha(text, light ? 0.06 : 0.065),
    chartTooltipBg: light ? text : mix(bg, text, 0.92),
    chartTooltipFg: light ? "#FFFFFF" : bg,
    hoverBg: surface2,
  };
}

// Obsidian skin: deep graphite layers, luminous active states, soft white type, one green signal.
const DARK_BASE = {
  mode: "dark",
  windowBg: "#0B0D10",
  surface: "#12151A",
  surface2: "#191D24",
  surface3: "#21262F",
  sidebarBg: "#0E1014",
  border: "rgba(242,244,247,0.085)",
  borderStrong: "rgba(242,244,247,0.18)",
  text: "#F2F4F7",
  textSecondary: "#A2A8B3",
  textTertiary: "#7E8591",
  blue: "#A2A8B3",
  blueBright: LIME.dark.accentBright,
  accent: LIME.dark.accent,
  accentSoft: LIME.dark.accentSoft,
  selected: "rgba(167,240,120,0.10)",
  green: LIME.dark.accent,
  red: "#F07474",
  orange: "#E9B85B",
  purple: "#B7A6FF",
  noteHighlight: "rgba(167,240,120,0.07)",
  noteBorder: "rgba(167,240,120,0.22)",
  glass: "rgba(18,21,26,0.88)",
  glassBorder: "rgba(242,244,247,0.12)",
  keycapBg: "#191D24",
  accentInk: LIME.dark.accentInk,
};
const DARK = {
  ...DARK_BASE,
  ...buildDerivedSurfaceTokens({
    mode: "dark",
    bg: DARK_BASE.windowBg,
    sidebarBg: DARK_BASE.sidebarBg,
    surface: DARK_BASE.surface,
    surface2: DARK_BASE.surface2,
    text: DARK_BASE.text,
    accent: DARK_BASE.accent,
  }),
};

// Crisp editorial light skin: warm mineral paper, pure white elevated cards, deep forest ink.
const LIGHT_BASE = {
  mode: "light",
  windowBg: "#F4F5F2",
  surface: "#FFFFFF",
  surface2: "#EBEDE8",
  surface3: "#DFE3DB",
  sidebarBg: "#ECEEE9",
  border: "rgba(24,33,25,0.10)",
  borderStrong: "rgba(24,33,25,0.22)",
  text: "#182119",
  textSecondary: "#4D584D",
  textTertiary: "#626E62",
  blue: "#4D584D",
  blueBright: LIME.light.accentBright,
  accent: LIME.light.accent,
  accentSoft: LIME.light.accentSoft,
  selected: "rgba(24,33,25,0.06)",
  green: LIME.light.accent,
  red: "#B42318",
  orange: "#9A5B00",
  purple: "#5B4BC4",
  noteHighlight: "rgba(46,116,40,0.07)",
  noteBorder: "rgba(46,116,40,0.22)",
  glass: "rgba(255,255,255,0.88)",
  glassBorder: "rgba(24,33,25,0.11)",
  keycapBg: "#FFFFFF",
  accentInk: LIME.light.accentInk,
};
const LIGHT = {
  ...LIGHT_BASE,
  ...buildDerivedSurfaceTokens({
    mode: "light",
    bg: LIGHT_BASE.windowBg,
    sidebarBg: LIGHT_BASE.sidebarBg,
    surface: LIGHT_BASE.surface,
    surface2: LIGHT_BASE.surface2,
    text: LIGHT_BASE.text,
    accent: LIGHT_BASE.accent,
  }),
};

// ---------------------------------------------------------------------------
// 23 game & paper skins on top of the two base appearances. Each skin derives
// every surface, chart, shadow, border, and contrast token automatically.
// ---------------------------------------------------------------------------
function buildPalette(skin) {
  const light = skin.mode === "light";
  const bg = skin.bg;
  const text = skin.text;
  const accent = skin.accent;
  const surface = light ? mix(bg, "#FFFFFF", 0.80) : mix(bg, text, 0.055);
  const sidebarBg = light ? mix(bg, text, 0.035) : mix(bg, "#000000", 0.36);
  const surface2 = light ? mix(bg, text, 0.06) : mix(bg, text, 0.105);
  const base = light ? LIGHT : DARK;
  return {
    ...base,
    mode: light ? "light" : "dark",
    windowBg: bg,
    sidebarBg,
    surface,
    surface2,
    surface3: light ? mix(bg, text, 0.11) : mix(bg, text, 0.17),
    border: alpha(text, light ? 0.11 : 0.10),
    borderStrong: alpha(text, light ? 0.22 : 0.23),
    text,
    textSecondary: mix(text, bg, light ? 0.30 : 0.30),
    textTertiary: mix(text, bg, light ? 0.44 : 0.46),
    blue: mix(text, bg, 0.34),
    blueBright: skin.accentBright || accent,
    accent,
    accentInk: accentInk(accent),
    accentBright: skin.accentBright || mix(accent, light ? "#000000" : "#FFFFFF", 0.28),
    accentSoft: alpha(accent, light ? 0.15 : 0.15),
    selected: alpha(text, light ? 0.065 : 0.095),
    green: accent,
    red: skin.red || (light ? "#C62828" : "#FF7A7A"),
    orange: skin.orange || (light ? "#A65A00" : "#FFB35C"),
    purple: skin.purple || (light ? "#5B4BC4" : "#C4B8FF"),
    noteHighlight: alpha(accent, 0.07),
    noteBorder: alpha(accent, 0.26),
    glass: alpha(surface, 0.88),
    glassBorder: alpha(text, 0.13),
    keycapBg: surface,
    ...buildDerivedSurfaceTokens({
      mode: light ? "light" : "dark",
      bg,
      sidebarBg,
      surface,
      surface2,
      text,
      accent,
    }),
  };
}

const LIGHT_SKINS = [
  { id: "rosewater", name: "Rosewater", mode: "light", bg: "#FDF1F2", text: "#2A1519", accent: "#B33F5E" },
  { id: "mint", name: "Mint", mode: "light", bg: "#F0F8F3", text: "#10231A", accent: "#1E7A56" },
  { id: "lilac", name: "Lilac", mode: "light", bg: "#F6F3FC", text: "#1D1630", accent: "#6A46C9" },
  { id: "sand", name: "Sand", mode: "light", bg: "#FAF5EC", text: "#241C10", accent: "#96601A" },
  { id: "graphite", name: "Graphite", mode: "light", bg: "#F3F4F6", text: "#15171B", accent: "#3D4A5C" },
];

const GAME_SKINS = [
  { id: "cyberpunk", name: "Cyberpunk", bg: "#07040F", text: "#F6F1FF", accent: "#FF3FA4" },
  { id: "hyrule", name: "Hyrule", bg: "#07140E", text: "#F2FBF4", accent: "#7BE495" },
  { id: "mushroom", name: "Mushroom", bg: "#150808", text: "#FFF4EF", accent: "#FFC93C" },
  { id: "blocks", name: "Blocks", bg: "#0E120C", text: "#F4FBF0", accent: "#7FD858" },
  { id: "hellwalk", name: "Hellwalk", bg: "#120705", text: "#FFF1EA", accent: "#FF6B3D" },
  { id: "aperture", name: "Aperture", mode: "light", bg: "#F4F6F8", text: "#0F1419", accent: "#1F6FEB" },
  { id: "impostor", name: "Impostor", bg: "#080C18", text: "#F3F6FF", accent: "#FF4747" },
  { id: "trainer", name: "Trainer", bg: "#0B1020", text: "#FFFBF0", accent: "#FFD43B" },
  { id: "blueblur", name: "Blue Blur", bg: "#041024", text: "#F0F8FF", accent: "#38BDF8" },
  { id: "arcade", name: "Arcade", bg: "#06060A", text: "#FFFDF2", accent: "#FFE14D" },
  { id: "tetris", name: "Tetris", bg: "#120A24", text: "#F6F0FF", accent: "#53E4FF" },
  { id: "island", name: "Island", mode: "light", bg: "#F3F7EE", text: "#12211A", accent: "#2F7D4F" },
  { id: "valley", name: "Valley", mode: "light", bg: "#FBF3E4", text: "#241A10", accent: "#B3541E" },
  { id: "tarnished", name: "Tarnished", bg: "#0C0A07", text: "#FBF5E8", accent: "#E4C580" },
  { id: "vice", name: "Vice", bg: "#0B0614", text: "#FFF0FB", accent: "#FF5CC8" },
  { id: "battle", name: "Battle", bg: "#0A0F2C", text: "#F1F0FF", accent: "#9D8CFF" },
  { id: "sparta", name: "Sparta", bg: "#120708", text: "#FFF2EE", accent: "#E8563F" },
  { id: "wolf", name: "Wolf", bg: "#0A0D0C", text: "#F7F4EC", accent: "#D8A23A" },
  { id: "spectre", name: "Spectre", bg: "#061019", text: "#EDF7FF", accent: "#45B6FF" },
  { id: "hollow", name: "Hollow", bg: "#05070C", text: "#F1F7FF", accent: "#8FD3FF" },
  { id: "payload", name: "Payload", bg: "#0A0E14", text: "#FFF6EA", accent: "#FF9E2C" },
  { id: "determination", name: "Determination", bg: "#0A0A0A", text: "#FFF5F5", accent: "#FF5A5A" },
  { id: "speedrun", name: "Speedrun", bg: "#0E0618", text: "#EFFFF8", accent: "#62F5B4" },
];

const GAME_THEMES = GAME_SKINS.map((skin) => buildPalette({ ...skin, mode: skin.mode || "dark" }));
const LIGHT_THEMES = LIGHT_SKINS.map((skin) => buildPalette(skin));

export const THEMES = {
  dark: DARK,
  light: LIGHT,
  ...Object.fromEntries(LIGHT_SKINS.map((skin, i) => [skin.id, LIGHT_THEMES[i]])),
  ...Object.fromEntries(GAME_SKINS.map((skin, i) => [skin.id, GAME_THEMES[i]])),
};

export const THEME_LIST = [
  { id: "light", name: "Light", group: "Base" },
  { id: "dark", name: "Dark", group: "Base" },
  ...LIGHT_SKINS.map((skin) => ({ id: skin.id, name: skin.name, group: "Light skins" })),
  ...GAME_SKINS.map((skin) => ({
    id: skin.id,
    name: skin.name,
    group: "Game skins",
  })),
].map((t) => {
  const p = THEMES[t.id];
  return {
    ...t,
    mode: p.mode,
    bg: p.windowBg,
    surface: p.surface,
    text: p.text,
    muted: p.textSecondary,
    accent: p.accent,
  };
});

export function themeId(theme) {
  return typeof theme === "string" && THEMES[theme] ? theme : "dark";
}

// Geometry + type scale. Rectangular controls, considered radii, editorial type.
export const RADIUS = { card: 16, panel: 14, tile: 11, chip: 9, input: 10 };
export const TYPE = {
  display: 34,
  hero: 32,
  title: 19,
  body: 14,
  label: 13,
  eyebrow: 11,
};

let currentMode = "light";

export const COLORS = { ...LIGHT };

export function getThemeMode() {
  return currentMode;
}

export function isLight() {
  return currentMode === "light";
}

// Invert-safe primary CTA tokens: reads live COLORS so every skin keeps contrast.
export const CTA = {
  get bg() { return COLORS.text; },
  get fg() { return currentMode === "light" ? "#FFFFFF" : COLORS.windowBg; },
  get bgHover() { return currentMode === "light" ? mix(COLORS.text, "#000000", 0.15) : "#FFFFFF"; },
};

export function applyTheme(theme) {
  const palette = THEMES[themeId(theme)];
  currentMode = palette.mode === "light" ? "light" : "dark";
  Object.assign(COLORS, palette);
  if (typeof document !== "undefined") {
    const r = document.documentElement.style;
    r.setProperty("--ovio-border", COLORS.border);
    r.setProperty("--ovio-border-strong", COLORS.borderStrong);
    r.setProperty("--ovio-surface", COLORS.surface);
    r.setProperty("--ovio-surface2", COLORS.surface2);
    r.setProperty("--ovio-surface3", COLORS.surface3);
    r.setProperty("--ovio-surface-raised", COLORS.surfaceRaised);
    r.setProperty("--ovio-surface-well", COLORS.surfaceWell);
    r.setProperty("--ovio-sidebar-bg", COLORS.sidebarBg);
    r.setProperty("--ovio-sidebar-glow", COLORS.sidebarGlow);
    r.setProperty("--ovio-nav-active-bg", COLORS.navActiveBg);
    r.setProperty("--ovio-card-sheen", COLORS.cardSheen);
    r.setProperty("--ovio-card-shadow", COLORS.cardShadow);
    r.setProperty("--ovio-window-bg", COLORS.windowBg);
    r.setProperty("--ovio-glass", COLORS.glass);
    r.setProperty("--ovio-glass-border", COLORS.glassBorder);
    r.setProperty("--ovio-keycap-bg", COLORS.keycapBg);
    r.setProperty("--ovio-text", COLORS.text);
    r.setProperty("--ovio-text-secondary", COLORS.textSecondary);
    r.setProperty("--ovio-text-tertiary", COLORS.textTertiary);
    r.setProperty("--ovio-focus", COLORS.accent);
    r.setProperty("--ovio-green", COLORS.green);
    r.setProperty("--ovio-blue", COLORS.blue);
    r.setProperty("--ovio-amber", COLORS.orange);
    r.setProperty("--ovio-purple", COLORS.purple);
    r.setProperty("--ovio-accent", COLORS.accent);
    r.setProperty("--ovio-accent-ink", COLORS.accentInk);
    r.setProperty("--ovio-accent-soft", COLORS.accentSoft);
    r.setProperty("--ovio-selected", COLORS.selected);
    r.setProperty("--ovio-lilac", currentMode === "light" ? "#ECE7F8" : "#2A2446");
    r.setProperty("--ovio-lilac-ink", currentMode === "light" ? "#3B2A7A" : "#D6CCFA");
    r.setProperty("--ovio-lilac-line", currentMode === "light" ? "#A58BE6" : "#7D68C4");
    r.setProperty("--ovio-warm-soft", currentMode === "light" ? "#FCE9D6" : "#3D2A18");
    r.setProperty("--ovio-warm-line", currentMode === "light" ? "#EE8A45" : "#B8743F");
    r.setProperty("--ovio-warm-ink", currentMode === "light" ? "#8A4310" : "#F5C79E");
    r.setProperty("--ovio-alert", currentMode === "light" ? "#F4D57A" : "#4A3F1F");
    r.setProperty("--ovio-alert-ink", currentMode === "light" ? "#7A5A00" : "#F4D57A");
    r.setProperty("--ovio-scroll-thumb", currentMode === "light" ? "rgba(10,10,10,0.16)" : "rgba(255,255,255,0.14)");
    r.setProperty("--ovio-scroll-thumb-hover", currentMode === "light" ? "rgba(10,10,10,0.28)" : "rgba(255,255,255,0.26)");
    r.setProperty("--ovio-selection", alpha(palette.accent, currentMode === "light" ? 0.28 : 0.32));
    document.documentElement.style.background = COLORS.windowBg;
  }
  return currentMode;
}

export function themeSwitchFx() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (root.classList.contains("ovio-anim-off")) return;
  root.classList.remove("ovio-theme-morph");
  void root.offsetWidth;
  root.classList.add("ovio-theme-morph");
  clearTimeout(themeSwitchFx._timer);
  themeSwitchFx._timer = setTimeout(() => root.classList.remove("ovio-theme-morph"), 520);
}

export const GRADIENTS = {
  get pageGlow() {
    return COLORS.windowBg;
  },
  get cardGlow() {
    return COLORS.cardSheen;
  },
  get sidebarGlow() {
    return COLORS.sidebarGlow;
  },
  orb:
    "radial-gradient(circle at 34% 30%, #E9F7C4 0%, #C6F55F 40%, #7FA52A 78%, #2C3B08 100%)",
};

export function orbStyle(size = 260) {
  return {
    width: size,
    height: size,
    borderRadius: "50%",
    background: "radial-gradient(circle at 34% 30%, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0.02) 55%, rgba(255,255,255,0) 100%)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
    position: "relative",
  };
}

export const PILL = {
  get primary() {
    return {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      border: "none",
      borderRadius: RADIUS.chip,
      background: CTA.bg,
      color: CTA.fg,
      fontWeight: 600,
      cursor: "pointer",
      transition: "background 160ms ease, opacity 160ms ease",
      boxShadow: "none",
    };
  },
  primaryHover: {
    opacity: 0.92,
  },
  secondary: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADIUS.chip,
    border: "1px solid var(--ovio-border-strong)",
    background: "transparent",
    color: "var(--ovio-text, #F2F4F1)",
    fontWeight: 600,
    cursor: "pointer",
    transition: "border-color 160ms ease, background 160ms ease",
  },
  secondaryHover: {
    background: "var(--ovio-surface2)",
  },
  ghost: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: RADIUS.chip,
    border: "none",
    background: "transparent",
    fontWeight: 500,
    cursor: "pointer",
    transition: "color 160ms ease, background 160ms ease",
  },
};

export function CARD(opts = {}) {
  const { pad = 22 } = opts;
  return {
    backgroundColor: COLORS.surface,
    backgroundImage: COLORS.cardSheen,
    border: `1px solid ${COLORS.border}`,
    borderRadius: RADIUS.card,
    boxShadow: COLORS.cardShadow,
    padding: pad,
  };
}

export function glowHover() {
  return {
    transition:
      "border-color 200ms ease, background 200ms ease, transform 200ms cubic-bezier(.16,1,.3,1)",
  };
}

export function glowIn() {
  return { borderColor: COLORS.borderStrong };
}

export function glowOut() {
  return { borderColor: COLORS.border };
}

export function badgeStyle(color = COLORS.textSecondary, extra = {}) {
  return {
    color,
    background: `${color}1A`,
    borderRadius: 6,
    fontSize: 10.5,
    fontWeight: 600,
    letterSpacing: "0.02em",
    padding: "3px 8px",
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    ...extra,
  };
}
