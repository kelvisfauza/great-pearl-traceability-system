import { DarkTheme, DefaultTheme, type Theme } from "expo-router";
import { colorScheme, useColorScheme } from "nativewind";
import { type ColorValue, DynamicColorIOS, Platform, StyleSheet } from "react-native";

export { brand } from "./brand";
export { innerRadius, radius } from "./radius";

// Spacing steps in pt; the same names as the Tailwind spacing tokens.
export const space = { inline: 4, stack: 8, item: 12, inset: 16, margin: 20, group: 32, pause: 48, hero: 96 } as const;

// One device pixel: the width of every separator line (`border-hairline`, `h-hairline` in classes).
export const hairline = StyleSheet.hairlineWidth;

// Hex mirror of the RGB channels in global.css — change a token in both places.
export const palette = {
  light: {
    background: "#f5f0e0",
    foreground: "#0b2a22",
    card: "#fffdf6",
    cardForeground: "#0b2a22",
    primary: "#064e3b",
    primaryForeground: "#ffffff",
    secondary: "#e5e2d3",
    secondaryForeground: "#0b2a22",
    muted: "#e5e2d3",
    mutedForeground: "#485c54",
    destructive: "#b3261e",
    destructiveForeground: "#ffffff",
    border: "#dbd9cc",
    input: "#e9e5d5",
  },
  dark: {
    background: "#04221b",
    foreground: "#f5f0e0",
    card: "#0a3329",
    cardForeground: "#f5f0e0",
    primary: "#c9a84c",
    primaryForeground: "#1a1405",
    secondary: "#12392f",
    secondaryForeground: "#f5f0e0",
    muted: "#12392f",
    mutedForeground: "#a9b8b0",
    destructive: "#ff6b5e",
    destructiveForeground: "#1a0503",
    border: "#1d4a3d",
    input: "#12392f",
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

// NativeWind's store is what `dark:` utilities read, so hook colors and utilities cannot disagree.
export function useAppColorScheme(): ColorScheme {
  return useColorScheme().colorScheme === "dark" ? "dark" : "light";
}

export function useThemeColors(): ThemeColors {
  return palette[useAppColorScheme()];
}

/**
 * A color with a light and a dark value, for style props on every platform (`DynamicColorIOS` throws on Android).
 *
 * iOS swaps it natively when the appearance changes. Android and web return the value for the scheme at the time
 * of the call, so call it while rendering a component that re-renders on a scheme change (one using `useThemeColors`).
 */
export function dynamicColor(light: string, dark: string): ColorValue {
  if (Platform.OS === "ios") return DynamicColorIOS({ light, dark });
  return colorScheme.get() === "dark" ? dark : light;
}

function navigationTheme(scheme: ColorScheme, base: Theme): Theme {
  const colors = palette[scheme];
  return {
    ...base,
    colors: {
      primary: colors.primary,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      notification: colors.destructive,
    },
  };
}

export const navigationThemes: Record<ColorScheme, Theme> = {
  light: navigationTheme("light", DefaultTheme),
  dark: navigationTheme("dark", DarkTheme),
};
