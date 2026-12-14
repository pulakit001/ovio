// Mobile design tokens.
//
// Same language as the desktop app — black canvas, one lime accent for
// intelligence, big soft cards — but sized for a thumb: bigger touch targets,
// tighter type scale, and safe-area padding instead of window chrome.

export const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "Inter", Roboto, "Helvetica Neue", Arial, sans-serif';

const DARK = {
  windowBg: "#000000",
  surface: "#0B0B0D",
  surface2: "#141416",
  surface3: "#1C1C20",
  border: "rgba(255,255,255,0.09)",
  borderStrong: "rgba(255,255,255,0.18)",
  text: "#F7F7F8",
  textSecondary: "#9C9CA4",
  textTertiary: "#66666E",
  accent: "#C6F55F",
  accentSoft: "rgba(198,245,95,0.14)",
  accentInk: "#0A0F02",
  red: "#FF5D5D",
  ctaBg: "#FFFFFF",
  ctaFg: "#0A0A0C",
};

const LIGHT = {
  windowBg: "#FAFAF8",
  surface: "#FFFFFF",
  surface2: "#F1F1EE",
  surface3: "#E7E7E2",
  border: "rgba(10,10,10,0.09)",
  borderStrong: "rgba(10,10,10,0.2)",
  text: "#131315",
  textSecondary: "#5B5B63",
  textTertiary: "#9A9AA2",
  accent: "#8FC22B",
  accentSoft: "rgba(143,194,43,0.16)",
  accentInk: "#0A0F02",
  red: "#E5484D",
  ctaBg: "#131315",
  ctaFg: "#FFFFFF",
};

export const THEMES = { dark: DARK, light: LIGHT };
export const COLORS = { ...DARK };

export function applyTheme(mode) {
  Object.assign(COLORS, THEMES[mode === "light" ? "light" : "dark"]);
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = mode === "light" ? "light" : "dark";
  root.style.setProperty("--ovio-bg", COLORS.windowBg);
  root.style.setProperty("--ovio-surface", COLORS.surface);
  root.style.setProperty("--ovio-surface-2", COLORS.surface2);
  root.style.setProperty("--ovio-surface-3", COLORS.surface3);
  root.style.setProperty("--ovio-cta-bg", COLORS.ctaBg);
  root.style.setProperty("--ovio-cta-fg", COLORS.ctaFg);
  root.style.setProperty("--ovio-border", COLORS.border);
  root.style.setProperty("--ovio-border-strong", COLORS.borderStrong);
  root.style.setProperty("--ovio-text", COLORS.text);
  root.style.setProperty("--ovio-text-2", COLORS.textSecondary);
  root.style.setProperty("--ovio-text-3", COLORS.textTertiary);
  root.style.setProperty("--ovio-accent", COLORS.accent);
  root.style.setProperty("--ovio-accent-soft", COLORS.accentSoft);
  root.style.setProperty("--ovio-accent-ink", COLORS.accentInk);
  root.style.setProperty("--ovio-red", COLORS.red);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", COLORS.windowBg);
}

export const RADIUS = { card: 22, tile: 16, chip: 999 };
