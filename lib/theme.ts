export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  borderInput: string;
  text: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  onAccent: string;
  success: string;
  danger: string;
  warning: string;
  shadow: string;
};

// one electric blue in both themes
const accent = "#2457FF";

export const light: Palette = {
  bg: "#F6F7F9",
  surface: "#FFFFFF",
  surface2: "#EEF0F4",
  border: "#E2E5EB",
  borderInput: "#C5CAD3",
  text: "#0F1115",
  textMuted: "#5E6573",
  accent,
  accentSoft: "#E8EDFF",
  onAccent: "#FFFFFF",
  success: "#128A4B",
  danger: "#D6334C",
  warning: "#B7791F",
  shadow: "rgba(15,17,21,0.08)",
};

export const dark: Palette = {
  bg: "#0B0C10",
  surface: "#14161C",
  surface2: "#1C1F27",
  border: "#2A2E38",
  borderInput: "#3A4050",
  text: "#F3F4F7",
  textMuted: "#9AA1AE",
  accent,
  accentSoft: "#1A2748",
  onAccent: "#FFFFFF",
  success: "#2BD68B",
  danger: "#FF6178",
  warning: "#FFCB45",
  shadow: "rgba(0,0,0,0.35)",
};

// camera is dark no matter which theme the rest of the app uses
export const camera = {
  bg: "#0A0B0E",
  found: "#FFFFFF",
  locking: "#FFCB45",
  locked: "#2BD68B",
  text: "#FFFFFF",
  muted: "rgba(255,255,255,0.72)",
};

export const space = { xxs: 4, xs: 8, sm: 12, md: 16, ml: 20, lg: 24, xl: 32, xxl: 48 };

export const radius = { xs: 6, sm: 10, md: 14, lg: 22, pill: 999 };

export const type = {
  micro: { fontSize: 11, lineHeight: 14, fontWeight: "600" as const },
  xs: { fontSize: 12, lineHeight: 16, fontWeight: "500" as const },
  sm: { fontSize: 14, lineHeight: 20, fontWeight: "400" as const },
  base: { fontSize: 16, lineHeight: 22, fontWeight: "400" as const },
  lg: { fontSize: 20, lineHeight: 26, fontWeight: "700" as const },
  xl: { fontSize: 28, lineHeight: 34, fontWeight: "700" as const },
  display: { fontSize: 40, lineHeight: 44, fontWeight: "800" as const },
};

export const CARD_RATIO = 88 / 63;

// kept so older imports still compile while screens move onto useTheme()
export const color = light;
