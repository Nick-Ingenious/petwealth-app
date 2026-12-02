/**
 * The customer app's look, carried over from app.petwealth.com (apps/portal) so the two read the
 * same: warm paper background, slate ink, lilac highlights, Sofia Pro text and Creolia display.
 */
export const colors = {
  canvas: "#FBF8F4",
  paper: "#FFFFFF",
  ink: "#19242B",
  inkSoft: "#101828",
  body: "#4A5565",
  muted: "#6F6A64",
  faint: "#8A847B",
  line: "#E7DFD4",
  lineSoft: "#EDE7DE",
  field: "#D1D3D5",
  tabTrack: "#EFE9E1",
  shortcut: "#F6F1EA",
  stone: "#F3ECE3",
  teal: "#0E4655",
  lilac: "#CAB3FF",
  lilac100: "#EFEAFE",
  lilac300: "#C9B8FB",
  violet: "#5B3FA8",
  sun50: "#FDF8EC",
  amber: "#F59E0B",
  danger: "#BE123C",
  dangerBg: "#FEF2F2",
  dangerLine: "#FECACA",
  success: "#065F46",
  successBg: "#DCFCE7",
  zinc100: "#F4F4F5",
  zinc200: "#E4E4E7",
  zinc500: "#71717A",
  zinc600: "#52525B",
  zinc700: "#3F3F46",
  zinc800: "#27272A",
} as const;

/** Font families registered in the root layout (useFonts). Sofia Pro weights follow the portal's mapping. */
export const fonts = {
  display: "Creolia",
  light: "SofiaPro-400",
  regular: "SofiaPro-500",
  medium: "SofiaPro-600",
  semibold: "SofiaPro-700",
  bold: "SofiaPro-800",
} as const;

export const fontFiles = {
  [fonts.display]: require("../../assets/fonts/Creolia.otf"),
  [fonts.light]: require("../../assets/fonts/SofiaPro-400.otf"),
  [fonts.regular]: require("../../assets/fonts/SofiaPro-500.otf"),
  [fonts.medium]: require("../../assets/fonts/SofiaPro-600.otf"),
  [fonts.semibold]: require("../../assets/fonts/SofiaPro-700.otf"),
  [fonts.bold]: require("../../assets/fonts/SofiaPro-800.otf"),
};

export const radius = { sm: 10, md: 14, lg: 20, xl: 24, pill: 999 } as const;

export const shadow = {
  card: { shadowColor: "#0F1729", shadowOpacity: 0.05, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
} as const;
