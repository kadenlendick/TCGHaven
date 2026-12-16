import Ionicons from "@expo/vector-icons/Ionicons";
import { Tabs } from "expo-router";
import { View } from "react-native";
import { usePalette } from "../../lib/theme-context";

function icon(off: React.ComponentProps<typeof Ionicons>["name"], on: React.ComponentProps<typeof Ionicons>["name"], muted: string) {
  return ({ focused, color: tint }: { focused: boolean; color: unknown }) => (
    <Ionicons name={focused ? on : off} size={24} color={typeof tint === "string" ? tint : muted} />
  );
}

function ScanIcon({ focused }: { focused: boolean }) {
  const color = usePalette();
  return (
    <View
      style={{
        width: 52,
        height: 52,
        borderRadius: 26,
        marginTop: -18,
        backgroundColor: color.accent,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: focused ? 3 : 0,
        borderColor: color.text,
      }}
    >
      <Ionicons name="scan" size={26} color={color.onAccent} />
    </View>
  );
}

export default function TabsLayout() {
  const color = usePalette();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.accent,
        tabBarInactiveTintColor: color.textMuted,
        tabBarStyle: { backgroundColor: color.surface, borderTopColor: color.border, borderTopWidth: 1 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Portfolio", tabBarIcon: icon("stats-chart-outline", "stats-chart", color.textMuted) }} />
      <Tabs.Screen name="collection" options={{ title: "Collection", tabBarIcon: icon("albums-outline", "albums", color.textMuted) }} />
      <Tabs.Screen
        name="scan"
        options={{
          title: "Scan",
          tabBarIcon: ({ focused }) => <ScanIcon focused={focused} />,
          tabBarStyle: { display: "none" },
        }}
      />
      <Tabs.Screen name="search" options={{ title: "Search", tabBarIcon: icon("search-outline", "search", color.textMuted) }} />
      <Tabs.Screen name="wishlist" options={{ title: "Wishlist", tabBarIcon: icon("heart-outline", "heart", color.textMuted) }} />
    </Tabs>
  );
}
