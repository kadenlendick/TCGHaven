import { DarkTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { loadStore } from "../lib/storage";
import { registerServiceWorker, requestPersistentStorage } from "../lib/pwa";
import { color } from "../lib/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});
registerServiceWorker();

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: color.bg,
    card: color.bg,
    primary: color.accent,
    text: color.text,
    border: color.border,
  },
};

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
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: color.bg },
          headerTintColor: color.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: color.bg },
          headerBackTitle: "Back",
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="card/[id]" options={{ title: "" }} />
        <Stack.Screen name="owned/[id]" options={{ title: "In your collection" }} />
        <Stack.Screen name="grade/[id]" options={{ title: "Condition check" }} />
        <Stack.Screen name="match" options={{ title: "Which card is it?" }} />
        <Stack.Screen name="settings" options={{ title: "Settings", presentation: "modal" }} />
        <Stack.Screen name="custom" options={{ title: "Add manually" }} />
      </Stack>
    </ThemeProvider>
  );
}
