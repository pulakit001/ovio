import React from "react";

// ============================================================================
// Ovio Custom Icon System
// ----------------------------------------------------------------------------
// A bespoke architectural line-icon family designed exclusively for Ovio.
// - Unified 20x20 grid, optical stroke weight via `--ovio-icon-stroke` (default 1.5)
// - Crisp square terminals and mitered/tight geometric joins (distinct from stock UI packs)
// - Strictly monochrome (`currentColor`) — never hardcoded accent fills or hues.
// ============================================================================

function IconBase({ size = 16, strokeWidth, className, style, children, title, ...rest }) {
  const sw = strokeWidth ?? "var(--ovio-icon-stroke, 1.5)";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="square"
      strokeLinejoin="miter"
      className={className}
      style={{ display: "inline-block", flexShrink: 0, ...style }}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      {...rest}
    >
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

// Navigation & Workspace
export const IconOverview = (p) => (
  <IconBase {...p}>
    <rect x="2.5" y="2.5" width="6.5" height="9" />
    <rect x="11" y="2.5" width="6.5" height="4.5" />
    <rect x="11" y="9" width="6.5" height="8.5" />
    <rect x="2.5" y="13.5" width="6.5" height="4" />
  </IconBase>
);

export const IconMic = (p) => (
  <IconBase {...p}>
    <rect x="7" y="2.5" width="6" height="9.5" rx="1" />
    <path d="M4.2 9.5v1.3a5.8 5.8 0 0 0 11.6 0V9.5" />
    <path d="M10 16.6V18" />
    <path d="M7.2 18h5.6" />
  </IconBase>
);

export const IconTune = (p) => (
  <IconBase {...p}>
    <path d="M3 5.5h8.5M14.5 5.5H17" />
    <rect x="11.5" y="3.8" width="3" height="3.4" />
    <path d="M3 10h2.5M8.5 10H17" />
    <rect x="5.5" y="8.3" width="3" height="3.4" />
    <path d="M3 14.5h9.5M15.5 14.5H17" />
    <rect x="12.5" y="12.8" width="3" height="3.4" />
  </IconBase>
);

export const IconHome = (p) => (
  <IconBase {...p}>
    <path d="M3 9.2 10 3.2l7 6" />
    <path d="M5 7.8V17h10V7.8" />
    <path d="M8.5 17v-4.5h3V17" />
  </IconBase>
);

export const IconSearch = (p) => (
  <IconBase {...p}>
    <path d="M8.8 3a5.8 5.8 0 1 0 0 11.6A5.8 5.8 0 0 0 8.8 3Z" />
    <path d="M13.2 13.2 17.2 17.2" />
  </IconBase>
);

export const IconSun = (p) => (
  <IconBase {...p}>
    <rect x="7" y="7" width="6" height="6" />
    <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" />
  </IconBase>
);

export const IconMoon = (p) => (
  <IconBase {...p}>
    <path d="M15.8 12.6A6.5 6.5 0 0 1 7.4 4.2a6.6 6.6 0 1 0 8.4 8.4Z" />
  </IconBase>
);

// Chevrons & Arrows
export const IconChevronLeft = (p) => (
  <IconBase {...p}><path d="M12.5 4.5 7 10l5.5 5.5" /></IconBase>
);

export const IconChevronRight = (p) => (
  <IconBase {...p}><path d="M7.5 4.5 13 10l-5.5 5.5" /></IconBase>
);

export const IconArrowLeft = (p) => (
  <IconBase {...p}><path d="M16.5 10H4M8.5 5.5 4 10l4.5 4.5" /></IconBase>
);

export const IconArrowRight = (p) => (
  <IconBase {...p}><path d="M3.5 10H16M11.5 5.5 16 10l-4.5 4.5" /></IconBase>
);

export const IconArrowUp = (p) => (
  <IconBase {...p}><path d="M10 16.5V4M5.5 8.5 10 4l4.5 4.5" /></IconBase>
);

export const IconArrowDown = (p) => (
  <IconBase {...p}><path d="M10 3.5V16M5.5 11.5 10 16l4.5-4.5" /></IconBase>
);

export const IconArrowUpRight = (p) => (
  <IconBase {...p}><path d="M5.5 14.5 14.5 5.5M7.5 5.5h7v7" /></IconBase>
);

export const IconReturn = (p) => (
  <IconBase {...p}><path d="M16 4v7H4.5M8.2 7.2 4.5 11l3.7 3.8" /></IconBase>
);

export const IconSend = (p) => (
  <IconBase {...p}>
    <path d="M3.5 16.5 17 10 3.5 3.5l2 6.5-2 6.5Z" />
    <path d="M5.5 10h6" />
  </IconBase>
);

// Actions & Controls
export const IconPlus = (p) => (
  <IconBase {...p}><path d="M10 3.5v13M3.5 10h13" /></IconBase>
);

export const IconClose = (p) => (
  <IconBase {...p}><path d="M4.5 4.5 15.5 15.5M15.5 4.5 4.5 15.5" /></IconBase>
);

export const IconCheck = (p) => (
  <IconBase {...p}><path d="M3.5 10.5 7.8 14.8 16.5 5.5" /></IconBase>
);

export const IconEdit = (p) => (
  <IconBase {...p}>
    <path d="M12.2 3.8 16.2 7.8 7 17H3v-4l9.2-9.2Z" />
    <path d="M10.4 5.6l4 4" />
  </IconBase>
);

export const IconTrash = (p) => (
  <IconBase {...p}>
    <path d="M3.5 5.5h13" />
    <path d="M7 5.5V3.5h6v2" />
    <path d="M5 5.5l.8 11.5h8.4L15 5.5" />
    <path d="M8.5 9v4.5M11.5 9v4.5" />
  </IconBase>
);

export const IconCopy = (p) => (
  <IconBase {...p}>
    <rect x="7" y="6.5" width="9.5" height="10.5" />
    <path d="M13 6.5V3.5H3.5V14h3.5" />
  </IconBase>
);

export const IconDownload = (p) => (
  <IconBase {...p}>
    <path d="M10 3v9.5M6.2 8.8 10 12.6l3.8-3.8" />
    <path d="M3.5 14v3h13v-3" />
  </IconBase>
);

export const IconUpload = (p) => (
  <IconBase {...p}>
    <path d="M10 13V3.5M6.2 7.2 10 3.4l3.8 3.8" />
    <path d="M3.5 14v3h13v-3" />
  </IconBase>
);

export const IconRefresh = (p) => (
  <IconBase {...p}>
    <path d="M16 10a6 6 0 1 1-1.6-4.1" />
    <path d="M16 3.5v3.2h-3.2" />
  </IconBase>
);

export const IconReset = (p) => (
  <IconBase {...p}>
    <path d="M4 10a6 6 0 1 0 1.8-4.2" />
    <path d="M4 3.5v3.2h3.2" />
  </IconBase>
);

export const IconZoomIn = (p) => (
  <IconBase {...p}>
    <path d="M8.8 3a5.8 5.8 0 1 0 0 11.6A5.8 5.8 0 0 0 8.8 3Z" />
    <path d="M13.2 13.2 17 17" />
    <path d="M8.8 6.4v4.8M6.4 8.8h4.8" />
  </IconBase>
);

export const IconZoomOut = (p) => (
  <IconBase {...p}>
    <path d="M8.8 3a5.8 5.8 0 1 0 0 11.6A5.8 5.8 0 0 0 8.8 3Z" />
    <path d="M13.2 13.2 17 17" />
    <path d="M6.4 8.8h4.8" />
  </IconBase>
);

export const IconExpand = (p) => (
  <IconBase {...p}>
    <path d="M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4" />
  </IconBase>
);

export const IconStop = (p) => (
  <IconBase {...p}>
    <rect x="4.5" y="4.5" width="11" height="11" fill="currentColor" stroke="none" />
  </IconBase>
);

// Files, Folders & Library
export const IconFolder = (p) => (
  <IconBase {...p}>
    <path d="M2.5 4.5h5.2l1.8 2h8v10h-15v-12Z" />
  </IconBase>
);

export const IconFolderAdd = (p) => (
  <IconBase {...p}>
    <path d="M2.5 4.5h5.2l1.8 2h8v10h-15v-12Z" />
    <path d="M10 9v5M7.5 11.5h5" />
  </IconBase>
);

export const IconFolderMove = (p) => (
  <IconBase {...p}>
    <path d="M2.5 4.5h5.2l1.8 2h8v10h-15v-12Z" />
    <path d="M7.5 11.5h5M10.5 9.5l2 2-2 2" />
  </IconBase>
);

export const IconInbox = (p) => (
  <IconBase {...p}>
    <path d="M2.8 11.2 5 4h10l2.2 7.2V16H2.8v-4.8Z" />
    <path d="M2.8 11.2h4.2l1.2 2h3.6l1.2-2h4.2" />
  </IconBase>
);

export const IconDoc = (p) => (
  <IconBase {...p}>
    <path d="M4.5 2.5h7.5l3.5 3.5v11.5h-11v-15Z" />
    <path d="M12 2.5v3.5h3.5" />
    <path d="M7.2 10h5.6M7.2 13h4" />
  </IconBase>
);

export const IconClip = (p) => (
  <IconBase {...p}>
    <path d="M13.8 7.5 8 13.3a2.2 2.2 0 0 1-3.1-3.1l6.4-6.4a3.6 3.6 0 0 1 5.1 5.1l-6.7 6.7" />
  </IconBase>
);

export const IconStack = (p) => (
  <IconBase {...p}>
    <path d="M3 6.5 10 3l7 3.5L10 10 3 6.5Z" />
    <path d="M3 10.5 10 14l7-3.5" />
    <path d="M3 14.2 10 17.7l7-3.5" />
  </IconBase>
);

export const IconMove = (p) => (
  <IconBase {...p}>
    <path d="M3 10h13M12 6l4 4-4 4" />
    <path d="M3 5v10" />
  </IconBase>
);

// Audio, Signal & Intelligence
export const IconSignal = (p) => (
  <IconBase {...p}>
    <path d="M3 10h1.6M7 5.5v9M10 3v14M13 6.5v7M16.5 10H17" />
  </IconBase>
);

export const IconSession = (p) => (
  <IconBase {...p}>
    <path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z" />
    <rect x="8.3" y="8.3" width="3.4" height="3.4" />
  </IconBase>
);

export const IconNode = (p) => (
  <IconBase {...p}>
    <rect x="3" y="3" width="14" height="14" rx="1" />
    <path d="M10 6.2v7.6M6.2 10h7.6" />
    <path d="M7.5 7.5l5 5M12.5 7.5l-5 5" opacity="0.55" />
  </IconBase>
);

export const IconCommand = (p) => (
  <IconBase {...p}>
    <path d="M10 2.8v2.2M10 15v2.2M2.8 10H5M15 10h2.2" />
    <path d="M10 6 14 10 10 14 6 10 10 6Z" />
  </IconBase>
);

export const IconTranscript = (p) => (
  <IconBase {...p}>
    <path d="M3 4h14v9.5H8.5L4.5 16.8v-3.3H3V4Z" />
    <path d="M6.2 7.5h7.6M6.2 10.2h5" />
  </IconBase>
);

export const IconMessage = (p) => (
  <IconBase {...p}>
    <path d="M3 4.2h14v9.2H7.5L3.5 16.6V4.2Z" />
  </IconBase>
);

export const IconNote = (p) => (
  <IconBase {...p}>
    <path d="M3.5 16.5h13" />
    <path d="M12.2 3.5 16 7.3 8.2 15H4.5v-3.7l7.7-7.8Z" />
  </IconBase>
);

// Metrics, Layout & System
export const IconClock = (p) => (
  <IconBase {...p}>
    <path d="M10 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Z" />
    <path d="M10 6.2V10l2.8 1.8" />
  </IconBase>
);

export const IconCalendar = (p) => (
  <IconBase {...p}>
    <rect x="3" y="4.5" width="14" height="12.5" />
    <path d="M3 8.2h14M6.8 2.5v3M13.2 2.5v3" />
  </IconBase>
);

export const IconBars = (p) => (
  <IconBase {...p}>
    <path d="M3 16.5h14" />
    <path d="M5.5 16.5v-5M10 16.5v-9.5M14.5 16.5v-7" />
  </IconBase>
);

export const IconTrend = (p) => (
  <IconBase {...p}>
    <path d="M3 14.5 7.5 9.8l3.2 2.6L16.5 6" />
    <path d="M12.5 6h4v4" />
  </IconBase>
);

export const IconPulse = (p) => (
  <IconBase {...p}>
    <path d="M2.5 10h3l2-5 3 10 2-5h5" />
  </IconBase>
);

export const IconGrid = (p) => (
  <IconBase {...p}>
    <rect x="3" y="3" width="6" height="6" />
    <rect x="11" y="3" width="6" height="6" />
    <rect x="3" y="11" width="6" height="6" />
    <rect x="11" y="11" width="6" height="6" />
  </IconBase>
);

export const IconRows = (p) => (
  <IconBase {...p}>
    <path d="M3 5h14M3 10h14M3 15h14" />
  </IconBase>
);

export const IconChecklist = (p) => (
  <IconBase {...p}>
    <path d="M3.2 5.8 4.8 7.4 7.5 4.2M10 6h7" />
    <path d="M3.2 13.8 4.8 15.4 7.5 12.2M10 14h7" />
  </IconBase>
);

export const IconPalette = (p) => (
  <IconBase {...p}>
    <rect x="3" y="3" width="14" height="14" />
    <path d="M3 9.5h14M9.5 9.5V17" />
    <rect x="12" y="12" width="2.5" height="2.5" fill="currentColor" stroke="none" />
  </IconBase>
);

export const IconType = (p) => (
  <IconBase {...p}>
    <path d="M4 5V3.5h12V5M10 3.5v13M7.2 16.5h5.6" />
  </IconBase>
);

export const IconStorage = (p) => (
  <IconBase {...p}>
    <rect x="3" y="3.5" width="14" height="5.5" />
    <rect x="3" y="11" width="14" height="5.5" />
    <path d="M6.2 6.2h.2M6.2 13.8h.2" strokeWidth="2.2" />
  </IconBase>
);

export const IconShield = (p) => (
  <IconBase {...p}>
    <path d="M10 2.6 16.5 5v5.2c0 3.4-2.6 5.9-6.5 7.2-3.9-1.3-6.5-3.8-6.5-7.2V5L10 2.6Z" />
  </IconBase>
);

export const IconLock = (p) => (
  <IconBase {...p}>
    <rect x="4" y="9" width="12" height="8" />
    <path d="M6.8 9V6.5a3.2 3.2 0 0 1 6.4 0V9" />
  </IconBase>
);

export const IconKey = (p) => (
  <IconBase {...p}>
    <path d="M7.5 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z" />
    <path d="M10.2 8.8 17 15.6M14.2 12.8l-1.8 1.8M16.5 15l-1.8 1.8" />
  </IconBase>
);

export const IconCpu = (p) => (
  <IconBase {...p}>
    <rect x="5.2" y="5.2" width="9.6" height="9.6" />
    <rect x="8.2" y="8.2" width="3.6" height="3.6" />
    <path d="M7.5 2.5v2.7M12.5 2.5v2.7M7.5 14.8v2.7M12.5 14.8v2.7M2.5 7.5h2.7M2.5 12.5h2.7M14.8 7.5h2.7M14.8 12.5h2.7" />
  </IconBase>
);

export const IconCloud = (p) => (
  <IconBase {...p}>
    <path d="M5.5 14.8h9.5a3.2 3.2 0 0 0 .4-6.4A4.5 4.5 0 0 0 6.8 7 3.6 3.6 0 0 0 5.5 14.8Z" />
  </IconBase>
);

export const IconHelp = (p) => (
  <IconBase {...p}>
    <rect x="3" y="3" width="14" height="14" />
    <path d="M7.8 7.8a2.2 2.2 0 1 1 3 2c-.6.3-.8.6-.8 1.4" />
    <path d="M10 13.8h.1" strokeWidth="2" />
  </IconBase>
);

export const IconBook = (p) => (
  <IconBase {...p}>
    <path d="M3 4.2h5.2c1 0 1.8.8 1.8 1.8v10.5c0-.8-.8-1.5-1.8-1.5H3V4.2Z" />
    <path d="M17 4.2h-5.2c-1 0-1.8.8-1.8 1.8v10.5c0-.8.8-1.5 1.8-1.5H17V4.2Z" />
  </IconBase>
);
