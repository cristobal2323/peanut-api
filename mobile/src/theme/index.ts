import { useColorScheme } from "react-native";
import { MD3LightTheme, configureFonts } from "react-native-paper";
import { usePreferencesStore } from "../store/preferences";

// Font families — loaded in app/_layout.tsx via expo-font
// "Pasaporte vivo": Fraunces (display), Plus Jakarta Sans (UI), JetBrains Mono (data)
export const fonts = {
  display: "Fraunces_600SemiBold",
  displayMedium: "Fraunces_500Medium",
  displayItalic: "Fraunces_500Medium_Italic",
  heading: "PlusJakartaSans_700Bold",
  headingMedium: "PlusJakartaSans_600SemiBold",
  body: "PlusJakartaSans_400Regular",
  bodyMedium: "PlusJakartaSans_500Medium",
  bodySemiBold: "PlusJakartaSans_600SemiBold",
  mono: "JetBrainsMono_400Regular",
  monoMedium: "JetBrainsMono_500Medium",
};

// ── "Pasaporte vivo" palettes ──
// Paper + ink, one accent (burnt amber). Status colours only for lost/safe/found.
export type Palette = {
  paper: string;
  paperRaised: string;
  paperSunk: string;
  ink: string;
  inkMuted: string;
  inkFaint: string;
  rule: string;
  /** Dark panels (biometric data, radar, tab bar) and the text that sits on them */
  panel: string;
  panelRaised: string;
  onPanel: string;
  onPanelMuted: string;
  panelRule: string;
  trufa: string;
  trufaSoft: string;
  /** Accent used as text/icon colour on paper */
  trufaDeep: string;
  /** Text on top of the accent */
  onTrufa: string;
  /** Primary button: ink on paper in light, paper on ink in dark */
  action: string;
  onAction: string;
  lost: string;
  safe: string;
  found: string;
  shadow: string;
};

export const palettes: Record<"light" | "dark", Palette> = {
  light: {
    paper: "#F3EEE4",
    paperRaised: "#FBF8F2",
    paperSunk: "#E9E2D4",
    ink: "#17120E",
    inkMuted: "#6B6257",
    inkFaint: "#A39A8C",
    rule: "rgba(23,18,14,0.12)",
    panel: "#17120E",
    panelRaised: "#231C16",
    onPanel: "#F3EEE4",
    onPanelMuted: "#9C9285",
    panelRule: "rgba(243,238,228,0.14)",
    trufa: "#E8791C",
    trufaSoft: "#F6D9B8",
    trufaDeep: "#B9560C",
    onTrufa: "#17120E",
    action: "#17120E",
    onAction: "#F3EEE4",
    lost: "#C8361F",
    safe: "#2C7A57",
    found: "#2A55C9",
    shadow: "#17120E",
  },
  dark: {
    paper: "#14100D",
    paperRaised: "#211A15",
    paperSunk: "#2C241D",
    ink: "#F3EEE4",
    inkMuted: "#B3A99B",
    inkFaint: "#7F766A",
    rule: "rgba(243,238,228,0.14)",
    panel: "#211A15",
    panelRaised: "#2C241D",
    onPanel: "#F3EEE4",
    onPanelMuted: "#9C9285",
    panelRule: "rgba(243,238,228,0.14)",
    trufa: "#E8791C",
    trufaSoft: "#4A2E14",
    trufaDeep: "#F2A157",
    onTrufa: "#17120E",
    action: "#F3EEE4",
    onAction: "#17120E",
    lost: "#EF6A50",
    safe: "#5DB58C",
    found: "#7C9CF2",
    shadow: "#000000",
  },
};

export type ThemeMode = "light" | "dark";

/**
 * Theme for redesigned screens. Screens that still read the static `colors`
 * export below are light-only, so the mode stays "light" unless the user
 * preference says otherwise (see store/preferences `themeMode`).
 */
export function useAppTheme(): { mode: ThemeMode; c: Palette } {
  const pref = usePreferencesStore((s) => s.themeMode);
  const system = useColorScheme();
  const mode: ThemeMode = pref === "system" ? (system === "dark" ? "dark" : "light") : pref;
  return { mode, c: palettes[mode] };
}

/** Spring presets (Reanimated withSpring) */
export const springs = {
  snappy: { damping: 18, stiffness: 260, mass: 0.9 },
  soft: { damping: 20, stiffness: 170, mass: 1 },
  playful: { damping: 11, stiffness: 220, mass: 0.9 },
};

const L = palettes.light;

// Legacy token names, remapped to the light "Pasaporte vivo" palette so that
// screens not yet redesigned already share the new colours.
export const colors = {
  // ── Primary ──
  primary: L.trufa,
  primaryContainer: L.trufaSoft,
  primaryFixed: L.trufaSoft,
  primaryFixedDim: L.trufaDeep,
  onPrimary: L.onTrufa,
  onPrimaryContainer: "#6B3207",

  // ── Secondary (Blue — "found" / map / info) ──
  secondary: L.found,
  secondaryContainer: "rgba(42,85,201,0.10)",
  secondaryFixed: "rgba(42,85,201,0.20)",
  onSecondary: "#ffffff",
  onSecondaryContainer: "#1B3680",

  // ── Tertiary (Green — "safe" / success) ──
  tertiary: L.safe,
  tertiaryContainer: "rgba(44,122,87,0.12)",
  tertiaryFixed: "rgba(44,122,87,0.22)",
  onTertiary: "#ffffff",
  onTertiaryContainer: "#1B4D37",

  // ── Error (Red — "lost" / destructive) ──
  error: L.lost,
  errorContainer: "rgba(200,54,31,0.08)",
  onError: "#ffffff",
  onErrorContainer: "#7A2012",

  // ── Surfaces ──
  background: L.paper,
  onBackground: L.ink,

  surface: L.paper,
  surfaceBright: L.paperRaised,
  surfaceDim: L.paperSunk,
  surfaceContainerLowest: L.paperRaised,
  surfaceContainerLow: "#EEE8DC",
  surfaceContainer: L.paperSunk,
  surfaceContainerHigh: "#E2DACA",
  surfaceContainerHighest: "#D9D0BE",
  surfaceVariant: "#EEE8DC",

  // ── Text ──
  onSurface: L.ink,
  onSurfaceVariant: L.inkMuted,
  surfaceTint: L.trufa,

  // ── Outlines ──
  outline: "rgba(23,18,14,0.16)",
  outlineVariant: "rgba(23,18,14,0.09)",

  // ── Inverse ──
  inverseSurface: L.panel,
  inverseOnSurface: L.onPanel,
  inversePrimary: L.trufaSoft,

  // ── Semantic aliases (legacy compatibility) ──
  textPrimary: L.ink,
  textSecondary: "#3D352D",
  textMuted: L.inkMuted,
  cardBackground: L.paperRaised,
  ghostBorder: "rgba(23,18,14,0.09)",

  // ── Extra accents (for status badges, banners) ──
  accentPurple: "#6D4FC2",
  accentPurpleContainer: "rgba(109,79,194,0.10)",
  accentBlue: L.found,
  accentBlueContainer: "rgba(42,85,201,0.10)",
  accentGreen: L.safe,
  accentGreenContainer: "rgba(44,122,87,0.12)",
  accentAmber: "#C98A0A",
  accentAmberContainer: "rgba(201,138,10,0.12)",
};

export const TrufaTheme = {
  ...MD3LightTheme,
  roundness: 14,
  fonts: configureFonts({ config: { fontFamily: fonts.body } }),
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.primary,
    primaryContainer: colors.primaryContainer,
    secondary: colors.secondary,
    secondaryContainer: colors.secondaryContainer,
    tertiary: colors.tertiary,
    tertiaryContainer: colors.tertiaryContainer,
    error: colors.error,
    errorContainer: colors.errorContainer,
    background: colors.background,
    surface: colors.surfaceContainerLowest,
    surfaceVariant: colors.surfaceVariant,
    onPrimary: colors.onPrimary,
    onSecondary: colors.onSecondary,
    onTertiary: colors.onTertiary,
    onSurface: colors.onSurface,
    onSurfaceVariant: colors.onSurfaceVariant,
    onError: colors.onError,
    onErrorContainer: colors.onErrorContainer,
    onBackground: colors.onBackground,
    outline: colors.outline,
    outlineVariant: colors.outlineVariant,
    inverseSurface: colors.inverseSurface,
    inverseOnSurface: colors.inverseOnSurface,
    inversePrimary: colors.inversePrimary,
    surfaceDisabled: colors.surfaceContainerHigh,
    elevation: {
      ...MD3LightTheme.colors.elevation,
      level0: colors.surface,
      level1: colors.surfaceContainerLow,
      level2: colors.surfaceContainer,
      level3: colors.surfaceContainerHigh,
      level4: colors.surfaceContainerHigh,
      level5: colors.surfaceContainerHighest,
    },
  },
};

// Spacing scale
export const spacing = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  xxl: 40,
};

// Corner radius tokens
export const radii = {
  sm: 8,
  md: 14,        // base — design uses rounded-[14px] on inputs/buttons
  inputFocus: 14,
  lg: 20,        // section cards
  xl: 24,        // primary cards
  xxl: 32,       // hero/biometric cards
  full: 9999,    // pills, buttons
};

// Ambient shadow preset
export const ambientShadow = {
  shadowColor: "#17120E",
  shadowOpacity: 0.06,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 12 },
  elevation: 2,
};

export const cardShadow = {
  shadowColor: "#17120E",
  shadowOpacity: 0.06,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
};
