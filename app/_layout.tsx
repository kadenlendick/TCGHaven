import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AppThemeProvider, useTheme } from "../lib/theme-context";
import { loadStore } from "../lib/storage";
import { registerServiceWorker, requestPersistentStorage } from "../lib/pwa";

SplashScreen.preventAutoHideAsync().catch(() => {});
registerServiceWorker();

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    requestPersistentStorage();
    loadStore().finally(() => {
      setReady(true);
      SplashScreen.hideAsync().catch(() => {});
    });
  }, []);
  if (!ready) return null;
  return (
    <AppThemeProvider>
      <ThemedStack />
    </AppThemeProvider>
  );
}

function ThemedStack() {
  const { colors, scheme } = useTheme();
  const base = scheme === "dark" ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{
        ...base,
        colors: { ...base.colors, background: colors.bg, card: colors.bg, primary: colors.accent, text: colors.text, border: colors.border },
      }}
    >
      <StatusBar style={scheme === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
          headerBackTitle: "Back",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="card/[id]" options={{ title: "" }} />
        <Stack.Screen name="owned/[id]" options={{ title: "In your collection" }} />
        <Stack.Screen name="grade/[id]" options={{ title: "Condition check" }} />
        <Stack.Screen name="settings" options={{ title: "Settings", presentation: "modal" }} />
        <Stack.Screen name="custom" options={{ title: "Add manually" }} />
      </Stack>
    </ThemeProvider>
  );
}
