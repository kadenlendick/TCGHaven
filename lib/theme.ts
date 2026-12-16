export const color = {
  bg: "#0e0c14",
  surface: "#1a1724",
  surface2: "#252135",
  border: "#332e47",
  borderInput: "#7a7394",
  text: "#f4f2fa",
  textMuted: "#a8a2bd",
  accent: "#9b7bff",
  onAccent: "#0e0c14",
  danger: "#ff6b7d",
  success: "#3ddc97",
  warning: "#ffc857",
};

export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 24, xl: 32, xxl: 48 };

export const radius = { sm: 8, md: 12, lg: 20, pill: 999 };

export const type = {
  xs: { fontSize: 12, lineHeight: 16, fontWeight: "500" as const },
  sm: { fontSize: 14, lineHeight: 20, fontWeight: "400" as const },
  base: { fontSize: 16, lineHeight: 24, fontWeight: "400" as const },
  lg: { fontSize: 20, lineHeight: 28, fontWeight: "600" as const },
  xl: { fontSize: 28, lineHeight: 34, fontWeight: "700" as const },
  display: { fontSize: 40, lineHeight: 44, fontWeight: "800" as const },
};

// pokemon card is 63mm by 88mm
export const CARD_RATIO = 88 / 63;
