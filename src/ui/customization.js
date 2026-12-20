// Ovio customization model — comprehensive live styling across Shell, Home,
// Recorder, and Typography. normalizeCustomization() guarantees backward
// compatibility with older settings files.

export const RECORDER_LAYOUTS = [
  { id: "classic", name: "Classic", desc: "Folders left, transcript right", sidebar: "left", panel: "right", stage: "center" },
  { id: "focus", name: "Focus", desc: "No folders, wider stage", sidebar: "none", panel: "right", stage: "center" },
  { id: "studio", name: "Studio", desc: "Transcript docks under stage", sidebar: "left", panel: "bottom", stage: "center" },
  { id: "mirror", name: "Mirror", desc: "Transcript on the left", sidebar: "left", panel: "left", stage: "center" },
  { id: "split", name: "Split", desc: "Stage top, transcript below", sidebar: "none", panel: "bottom", stage: "top" },
  { id: "cinema", name: "Cinema", desc: "Stage only, no side panels", sidebar: "none", panel: "hidden", stage: "center" },
  { id: "console", name: "Console", desc: "Stage pinned high, notes right", sidebar: "none", panel: "right", stage: "top" },
  { id: "flip", name: "Flip", desc: "Folders right, transcript left", sidebar: "right", panel: "left", stage: "center" },
  { id: "compact", name: "Compact", desc: "Everything pulled up tight", sidebar: "left", panel: "right", stage: "top" },
  { id: "lounge", name: "Lounge", desc: "Folders right, transcript below", sidebar: "right", panel: "bottom", stage: "center" },
];

export function recorderLayout(id) {
  return RECORDER_LAYOUTS.find((layout) => layout.id === id) || RECORDER_LAYOUTS[0];
}

export const HOME_LAYOUTS = [
  { id: "classic", name: "Classic", desc: "Greeting left, balanced grid", header: "left", cards: "grid", width: 1180 },
  { id: "centered", name: "Centered", desc: "Centered greeting, card grid", header: "center", cards: "grid", width: 1080 },
  { id: "editorial", name: "Editorial", desc: "Narrow, spacious cards", header: "left", cards: "wide", width: 980 },
  { id: "compact", name: "Compact", desc: "Tight header, dense grid", header: "compact", cards: "dense", width: 1220 },
  { id: "gallery", name: "Gallery", desc: "Centered, dense grid", header: "center", cards: "dense", width: 1180 },
  { id: "ledger", name: "Ledger", desc: "One project per row", header: "left", cards: "list", width: 920 },
  { id: "showcase", name: "Showcase", desc: "Centered, large cards", header: "center", cards: "wide", width: 1160 },
  { id: "focus", name: "Focus", desc: "Small header, narrow page", header: "compact", cards: "grid", width: 900 },
  { id: "wide", name: "Wide", desc: "Full width, expansive grid", header: "left", cards: "grid", width: 1380 },
  { id: "stack", name: "Stack", desc: "Centered, single column", header: "center", cards: "list", width: 980 },
];

export function homeLayout(id) {
  return HOME_LAYOUTS.find((layout) => layout.id === id) || HOME_LAYOUTS[0];
}

// Global geometry, surface, and icon presets applied to the whole desktop app.
export const CORNER_PRESETS = [
  { id: "sharp", label: "Sharp", card: 6, panel: 5, tile: 4, chip: 4 },
  { id: "architectural", label: "Crisp", card: 12, panel: 10, tile: 8, chip: 7 },
  { id: "balanced", label: "Balanced", card: 16, panel: 13, tile: 10, chip: 9 },
  { id: "soft", label: "Soft", card: 22, panel: 18, tile: 14, chip: 12 },
];

export const DEPTH_PRESETS = [
  { id: "flat", label: "Flat" },
  { id: "subtle", label: "Subtle" },
  { id: "elevated", label: "Elevated" },
];

export const BORDER_PRESETS = [
  { id: "quiet", label: "Quiet" },
  { id: "standard", label: "Standard" },
  { id: "crisp", label: "Crisp" },
];

export const ICON_WEIGHTS = [
  { id: "fine", label: "Fine", value: 1.25 },
  { id: "regular", label: "Regular", value: 1.5 },
  { id: "bold", label: "Bold", value: 1.9 },
];

export const DENSITY_PRESETS = [
  { id: "compact", label: "Compact", padX: 24, padY: 18, gap: 12 },
  { id: "standard", label: "Standard", padX: 34, padY: 24, gap: 16 },
  { id: "spacious", label: "Spacious", padX: 46, padY: 32, gap: 22 },
];

export const SIDEBAR_MODES = [
  { id: "expanded", label: "Expanded" },
  { id: "compact", label: "Icon rail" },
  { id: "hidden", label: "Hidden" },
];

export const SHELL_ELEMENTS = [
  { id: "railProjects", label: "Sidebar project shortcuts", hint: "Quick-jump folder list in the left rail" },
  { id: "railStatus", label: "Sidebar engine status", hint: "Live speech & AI status card at the bottom" },
  { id: "telemetry", label: "Top bar session telemetry", hint: "Session count & total duration readout" },
];

export const HOME_ELEMENTS = [
  { id: "greeting", label: "Greeting heading", hint: "Time-of-day headline at the top" },
  { id: "subtitle", label: "Greeting subtitle", hint: "Secondary line under the headline" },
  { id: "ask", label: "Universal Ask bar", hint: "Ask across recordings or jump anywhere" },
  { id: "askChips", label: "Suggested prompt buttons", hint: "Starter queries beneath the Ask bar" },
  { id: "stats", label: "KPI metric strip", hint: "Sessions, duration, AI notes & lines row" },
  { id: "activityBand", label: "Activity & recent band", hint: "Cadence chart beside recent sessions" },
  { id: "cadenceChart", label: "Recording cadence chart", hint: "14d / 30d captured minutes graph" },
  { id: "recentSessions", label: "Recent sessions list", hint: "Latest recordings quick table" },
  { id: "viewSwitcher", label: "Library view switcher", hint: "Cards, Timeline and Table toggle" },
  { id: "newProject", label: "New project button", hint: "Create a project straight from Home" },
  { id: "generalCard", label: "General Folder card", hint: "Pinned inbox card in the library" },
  { id: "projectCards", label: "Project cards grid", hint: "All project folders in the library" },
  { id: "cardSparklines", label: "Card activity sparklines", hint: "7-day mini trend line on each card" },
  { id: "cardFooter", label: "Card footer bar", hint: "Latest session date & open link" },
];

export const HOME_VIEW_MODES = [
  { id: "cards", label: "Cards" },
  { id: "timeline", label: "Timeline" },
  { id: "table", label: "Table" },
];

export const HOME_CARD_STYLES = [
  { id: "surface", label: "Surface" },
  { id: "minimal", label: "Minimal" },
  { id: "outlined", label: "Outlined" },
];

export const HOME_GRID_GAPS = [
  { id: "tight", label: "Tight", value: 10 },
  { id: "balanced", label: "Balanced", value: 14 },
  { id: "airy", label: "Airy", value: 20 },
];

export const HOME_COLOR_TARGETS = [
  { id: "background", label: "Page background", hint: "Behind the entire Home workspace" },
  { id: "greeting", label: "Greeting title", hint: "The main heading" },
  { id: "subtitle", label: "Greeting subtitle", hint: "Line beneath the heading" },
  { id: "ask", label: "Ask bar fill", hint: "Search & ask input background" },
  { id: "record", label: "New recording button", hint: "Primary button fill beside greeting" },
  { id: "stats", label: "KPI card background", hint: "Metric tiles fill colour" },
  { id: "charts", label: "Chart line colour", hint: "Cadence & sparkline stroke" },
  { id: "section", label: "Section heading", hint: "Projects / Timeline title colour" },
  { id: "cards", label: "Project card tint", hint: "Border/accent tint for cards" },
  { id: "cardBg", label: "Project card surface", hint: "Card background override" },
  { id: "sidebar", label: "App sidebar fill", hint: "Left navigation rail background" },
  { id: "header", label: "Top bar fill", hint: "Window header background" },
];

export const REC_STAGE_FRAMES = [
  { id: "card", label: "Framed card" },
  { id: "open", label: "Open canvas" },
];

export const REC_WAVE_STYLES = [
  { id: "bars", label: "Bars" },
  { id: "minimal", label: "Thin line" },
  { id: "blocks", label: "Blocks" },
  { id: "hidden", label: "Hidden" },
];

export const REC_TIMER_SIZES = [
  { id: "compact", label: "Compact", value: 44 },
  { id: "standard", label: "Standard", value: 58 },
  { id: "large", label: "Large", value: 76 },
];

export const REC_TIMER_WEIGHTS = [
  { id: "light", label: "Light", value: 260 },
  { id: "regular", label: "Regular", value: 420 },
  { id: "bold", label: "Bold", value: 650 },
];

export const REC_ELEMENTS = [
  { id: "showStatusLine", label: "Live status header", hint: "Listening / Paused label inside stage" },
  { id: "showLineCount", label: "Transcript line count", hint: "Running line counter on the stage" },
  { id: "showTimestamps", label: "Transcript timestamps", hint: "Time label above every utterance" },
  { id: "showAskBar", label: "Inline Ask chat bar", hint: "Question input at the bottom of the panel" },
  { id: "showVault", label: "Folder files vault", hint: "Attachments drawer below folder recordings" },
  { id: "showFinishBtn", label: "AI Notes shortcut button", hint: "Quick button beside the record control" },
];

export const REC_COLOR_TARGETS = [
  { id: "stage", label: "Stage canvas", hint: "Behind the recording studio" },
  { id: "stageCard", label: "Stage card fill", hint: "Surface behind timer & controls" },
  { id: "panel", label: "Transcript panel", hint: "The side or docked panel background" },
  { id: "sidebar", label: "Folder sidebar", hint: "Projects and folders explorer" },
  { id: "record", label: "Record button fill", hint: "Centre transport button background" },
  { id: "timer", label: "Timer readout", hint: "The elapsed time digits" },
  { id: "wave", label: "Waveform bars", hint: "Live audio level visualization" },
  { id: "transcriptText", label: "Transcript text", hint: "Spoken words colour" },
  { id: "notesBg", label: "Notes sheet fill", hint: "Docked free-form writing surface" },
];

export const STT_LANGUAGES = {
  parakeet: [
    "English", "Spanish", "French", "German", "Italian", "Portuguese",
    "Dutch", "Polish", "Czech", "Slovak", "Hungarian", "Romanian",
    "Bulgarian", "Croatian", "Serbian", "Slovenian", "Greek", "Russian",
    "Ukrainian", "Danish", "Swedish", "Norwegian", "Finnish", "Estonian",
    "Latvian", "Lithuanian", "Maltese",
  ],
  qwen3: [
    "English", "Hindi", "Arabic", "Chinese", "Cantonese", "Japanese",
    "Korean", "Vietnamese", "Thai", "Indonesian", "Malay", "Filipino",
    "Spanish", "French", "German", "Italian", "Portuguese", "Dutch",
    "Polish", "Czech", "Russian", "Greek", "Turkish", "Swedish",
    "Danish", "Finnish", "Hungarian", "Romanian", "Persian", "Macedonian",
  ],
  nemotron: [
    "English", "Spanish", "French", "German", "Italian", "Portuguese",
    "Dutch", "Polish", "Czech", "Russian", "Ukrainian", "Greek", "Turkish",
    "Arabic", "Hebrew", "Hindi", "Bengali", "Tamil", "Telugu", "Urdu",
    "Japanese", "Korean", "Mandarin Chinese", "Cantonese", "Vietnamese",
    "Thai", "Indonesian", "Malay", "Filipino", "Swedish", "Danish",
    "Norwegian", "Finnish", "Hungarian", "Romanian", "Bulgarian",
  ],
};

export const STT_MODELS = [
  { id: "parakeet", label: "Parakeet-TDT v3" },
  { id: "qwen3", label: "Qwen3-ASR 0.6B" },
];

export const DEFAULT_TRANSCRIPTION = {
  accuracy: 85,
  languageByModel: { parakeet: "auto", qwen3: "auto" },
  englishOutput: true,
};

export function normalizeTranscription(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const byModel = source.languageByModel && typeof source.languageByModel === "object" ? source.languageByModel : {};
  const accuracy = Number.isFinite(Number(source.accuracy)) ? Math.max(0, Math.min(100, Math.round(Number(source.accuracy)))) : DEFAULT_TRANSCRIPTION.accuracy;
  return {
    accuracy,
    englishOutput: source.englishOutput !== false,
    languageByModel: Object.fromEntries(
      STT_MODELS.map((model) => {
        const value = byModel[model.id];
        return [model.id, value === "auto" || STT_LANGUAGES[model.id].includes(value) ? value || "auto" : "auto"];
      })
    ),
  };
}

export const FONTS = [
  { id: "system", label: "System", stack: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "InterVar", "Helvetica Neue", Arial, sans-serif' },
  { id: "rounded", label: "Rounded", stack: '"SF Pro Rounded", ui-rounded, "Avenir Next", "Nunito", "Segoe UI", sans-serif' },
  { id: "grotesk", label: "Grotesk", stack: '"Avenir Next", Avenir, "Helvetica Neue", "Segoe UI", Arial, sans-serif' },
  { id: "serif", label: "Serif", stack: '"New York", "Iowan Old Style", Georgia, "Times New Roman", serif' },
  { id: "classic", label: "Classic", stack: 'Optima, Palatino, "Palatino Linotype", "Book Antiqua", Georgia, serif' },
  { id: "mono", label: "Mono", stack: '"SF Mono", ui-monospace, Menlo, Monaco, "Cascadia Code", monospace' },
  { id: "condensed", label: "Condensed", stack: '"Helvetica Neue", "Arial Narrow", "Roboto Condensed", "Segoe UI", sans-serif' },
  { id: "typewriter", label: "Typewriter", stack: 'Courier, "Courier New", "American Typewriter", monospace' },
];

export function fontStack(id) {
  return (FONTS.find((font) => font.id === id) || FONTS[0]).stack;
}

export function inkOn(color) {
  const value = String(color || "").replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(value)) return "#FFFFFF";
  const n = parseInt(value, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.45 ? "#0A0A0C" : "#FFFFFF";
}

// Monochrome typographic symbols instead of emoji stickers for project cards.
export const PROJECT_ICONS = [
  "", "◈", "◎", "△", "□", "◇", "○", "●", "◆",
  "▲", "■", "◧", "◨", "⊞", "⊘", "⟐", "⌖", "§",
];

export const DEFAULT_CUSTOMIZATION = {
  shell: {
    corners: "balanced",
    depth: "subtle",
    borders: "standard",
    iconWeight: "regular",
    density: "standard",
    sidebarMode: "expanded",
    sidebarWidth: 232,
    railProjects: true,
    railStatus: true,
    telemetry: true,
  },
  home: {
    greeting: true,
    subtitle: true,
    ask: true,
    askChips: true,
    stats: true,
    activityBand: true,
    cadenceChart: true,
    recentSessions: true,
    viewSwitcher: true,
    newProject: true,
    generalCard: true,
    projectCards: true,
    cardSparklines: true,
    cardFooter: true,
    layout: "classic",
    defaultView: "cards",
    cardStyle: "surface",
    gridGap: "balanced",
    maxWidth: 0, // 0 means follow layout preset width
    colors: {},
    order: [],
  },
  fonts: { home: "system", recorder: "system" },
  projects: {},
  recorder: {
    layout: "classic",
    stageFrame: "card",
    waveStyle: "bars",
    timerSize: "standard",
    timerWeight: "light",
    panelWidth: 400,
    showStatusLine: true,
    showLineCount: true,
    showTimestamps: true,
    showAskBar: true,
    showVault: true,
    showFinishBtn: true,
    colors: {},
  },
};

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export function normalizeCustomization(raw) {
  const source = isObject(raw) ? raw : {};
  const shell = isObject(source.shell) ? source.shell : {};
  const home = isObject(source.home) ? source.home : {};
  const recorder = isObject(source.recorder) ? source.recorder : {};
  const rColors = isObject(recorder.colors) ? recorder.colors : {};
  const hColors = isObject(home.colors) ? home.colors : {};
  const projects = isObject(source.projects) ? source.projects : {};

  const sidebarWidth = Number.isFinite(Number(shell.sidebarWidth))
    ? Math.max(192, Math.min(300, Math.round(Number(shell.sidebarWidth))))
    : 232;
  const panelWidth = Number.isFinite(Number(recorder.panelWidth))
    ? Math.max(300, Math.min(580, Math.round(Number(recorder.panelWidth))))
    : 400;
  const maxWidth = Number.isFinite(Number(home.maxWidth)) && Number(home.maxWidth) >= 760
    ? Math.min(1560, Math.round(Number(home.maxWidth)))
    : 0;

  return {
    shell: {
      corners: CORNER_PRESETS.some((p) => p.id === shell.corners) ? shell.corners : "balanced",
      depth: DEPTH_PRESETS.some((p) => p.id === shell.depth) ? shell.depth : "subtle",
      borders: BORDER_PRESETS.some((p) => p.id === shell.borders) ? shell.borders : "standard",
      iconWeight: ICON_WEIGHTS.some((p) => p.id === shell.iconWeight) ? shell.iconWeight : "regular",
      density: DENSITY_PRESETS.some((p) => p.id === shell.density) ? shell.density : "standard",
      sidebarMode: SIDEBAR_MODES.some((p) => p.id === shell.sidebarMode) ? shell.sidebarMode : "expanded",
      sidebarWidth,
      railProjects: shell.railProjects !== false,
      railStatus: shell.railStatus !== false,
      telemetry: shell.telemetry !== false,
    },
    home: {
      greeting: home.greeting !== false,
      subtitle: home.subtitle !== false,
      ask: home.ask !== false,
      askChips: home.askChips !== false,
      stats: home.stats !== false,
      activityBand: home.activityBand !== false,
      cadenceChart: home.cadenceChart !== false,
      recentSessions: home.recentSessions !== false,
      viewSwitcher: home.viewSwitcher !== false,
      newProject: home.newProject !== false,
      generalCard: home.generalCard !== false,
      projectCards: home.projectCards !== false,
      cardSparklines: home.cardSparklines !== false,
      cardFooter: home.cardFooter !== false,
      layout: homeLayout(home.layout).id,
      defaultView: HOME_VIEW_MODES.some((m) => m.id === home.defaultView) ? home.defaultView : "cards",
      cardStyle: HOME_CARD_STYLES.some((m) => m.id === home.cardStyle) ? home.cardStyle : "surface",
      gridGap: HOME_GRID_GAPS.some((m) => m.id === home.gridGap) ? home.gridGap : "balanced",
      maxWidth,
      colors: Object.fromEntries(
        HOME_COLOR_TARGETS.map((target) => [
          target.id,
          typeof hColors[target.id] === "string" ? hColors[target.id] : "",
        ])
      ),
      order: Array.isArray(home.order) ? home.order.filter((id) => typeof id === "string") : [],
    },
    fonts: {
      home: FONTS.some((font) => font.id === source.fonts?.home) ? source.fonts.home : "system",
      recorder: FONTS.some((font) => font.id === source.fonts?.recorder) ? source.fonts.recorder : "system",
    },
    projects: Object.fromEntries(
      Object.entries(projects).map(([id, entry]) => [
        id,
        {
          color: typeof entry?.color === "string" ? entry.color : "",
          icon: typeof entry?.icon === "string" ? entry.icon : "",
        },
      ])
    ),
    recorder: {
      layout: recorderLayout(recorder.layout).id,
      stageFrame: REC_STAGE_FRAMES.some((m) => m.id === recorder.stageFrame) ? recorder.stageFrame : "card",
      waveStyle: REC_WAVE_STYLES.some((m) => m.id === recorder.waveStyle) ? recorder.waveStyle : "bars",
      timerSize: REC_TIMER_SIZES.some((m) => m.id === recorder.timerSize) ? recorder.timerSize : "standard",
      timerWeight: REC_TIMER_WEIGHTS.some((m) => m.id === recorder.timerWeight) ? recorder.timerWeight : "light",
      panelWidth,
      showStatusLine: recorder.showStatusLine !== false,
      showLineCount: recorder.showLineCount !== false,
      showTimestamps: recorder.showTimestamps !== false,
      showAskBar: recorder.showAskBar !== false,
      showVault: recorder.showVault !== false,
      showFinishBtn: recorder.showFinishBtn !== false,
      colors: Object.fromEntries(
        REC_COLOR_TARGETS.map((target) => [
          target.id,
          typeof rColors[target.id] === "string" ? rColors[target.id] : "",
        ])
      ),
    },
  };
}

export function cornerTokens(id) {
  return CORNER_PRESETS.find((p) => p.id === id) || CORNER_PRESETS[2];
}
export function densityTokens(id) {
  return DENSITY_PRESETS.find((p) => p.id === id) || DENSITY_PRESETS[1];
}
export function iconWeightValue(id) {
  return (ICON_WEIGHTS.find((p) => p.id === id) || ICON_WEIGHTS[1]).value;
}
export function gridGapValue(id) {
  return (HOME_GRID_GAPS.find((p) => p.id === id) || HOME_GRID_GAPS[1]).value;
}
export function timerSizeValue(id) {
  return (REC_TIMER_SIZES.find((p) => p.id === id) || REC_TIMER_SIZES[1]).value;
}
export function timerWeightValue(id) {
  return (REC_TIMER_WEIGHTS.find((p) => p.id === id) || REC_TIMER_WEIGHTS[0]).value;
}

export function orderProjects(list, order) {
  if (!Array.isArray(order) || order.length === 0) return list;
  const rank = new Map(order.map((id, index) => [id, index]));
  return list
    .slice()
    .sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id) : Number.MAX_SAFE_INTEGER;
      const rb = rank.has(b.id) ? rank.get(b.id) : Number.MAX_SAFE_INTEGER;
      return ra - rb;
    });
}

export function withAlpha(hex, alpha) {
  const value = String(hex || "").replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(value)) return `rgba(255,255,255,${alpha})`;
  const n = parseInt(value, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
