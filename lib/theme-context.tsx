import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { updateSettings, useStore } from "./storage";
import { dark, light, type Palette } from "./theme";
import type { ThemePreference } from "./types";

type ThemeValue = {
  scheme: "light" | "dark";
  preference: ThemePreference;
  colors: Palette;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeValue>({
  scheme: "light",
  preference: "system",
  colors: light,
  setPreference: () => {},
});

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const preference = useStore((s) => s.settings.theme ?? "system");
  const scheme = preference === "system" ? (system === "dark" ? "dark" : "light") : preference;
  const value = useMemo<ThemeValue>(
    () => ({
      scheme,
      preference,
      colors: scheme === "dark" ? dark : light,
      setPreference: (next) => updateSettings({ theme: next }),
    }),
    [scheme, preference],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function usePalette() {
  return useContext(ThemeContext).colors;
}

export function useTheme() {
  return useContext(ThemeContext);
}
