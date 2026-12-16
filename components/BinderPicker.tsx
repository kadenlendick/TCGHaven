import { Pressable, View } from "react-native";
import { binders } from "../lib/storage";
import { radius, space } from "../lib/theme";
import { usePalette } from "../lib/theme-context";
import { Field, T } from "./ui";

export function BinderPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const color = usePalette();
  const names = binders();
  return (
    <View style={{ gap: space.xs }}>
      <Field label="Binder (optional)" value={value} onChangeText={onChange} placeholder="e.g. Main binder, For trade" autoCorrect={false} />
      {names.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
          {names.map((name) => {
            const on = value === name;
            return (
              <Pressable
                key={name}
                accessibilityRole="button"
                onPress={() => onChange(on ? "" : name)}
                style={{
                  paddingHorizontal: space.sm,
                  minHeight: 32,
                  justifyContent: "center",
                  borderRadius: radius.pill,
                  backgroundColor: on ? color.accent : color.surface2,
                }}
              >
                <T size="sm" style={{ color: on ? color.onAccent : color.text }}>
                  {name}
                </T>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
