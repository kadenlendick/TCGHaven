import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import { imageUrl } from "../lib/cards";
import { usePalette } from "../lib/theme-context";
import { CARD_RATIO, light as color, radius, space, type as textType } from "../lib/theme";

type IconName = React.ComponentProps<typeof Ionicons>["name"];
type Size = keyof typeof textType;
type Tone = "up" | "down" | "accent" | "warning";

export function T({
  children,
  size = "base",
  muted,
  tone,
  weight,
  align,
  style,
  lines,
}: {
  children?: ReactNode;
  size?: Size;
  muted?: boolean;
  tone?: Tone;
  weight?: TextStyle["fontWeight"];
  align?: TextStyle["textAlign"];
  style?: StyleProp<TextStyle>;
  lines?: number;
}) {
  const color = usePalette();
  const toneColor = { up: color.success, down: color.danger, accent: color.accent, warning: color.warning };
  const ink = tone ? toneColor[tone] : muted ? color.textMuted : color.text;
  return (
    <Text numberOfLines={lines} style={[textType[size], { color: ink, textAlign: align }, weight ? { fontWeight: weight } : null, style]}>
      {children}
    </Text>
  );
}

export function Screen({
  children,
  scroll = true,
  edges = ["top"],
  refresh,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  refresh?: ReactNode;
}) {
  const color = usePalette();
  const body = scroll ? (
    <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled" refreshControl={refresh as never}>
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.scrollBody, { flex: 1 }]}>{children}</View>
  );
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: color.bg }]} edges={edges}>
      {body}
    </SafeAreaView>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const color = usePalette();
  const background = { primary: color.accent, secondary: color.surface2, ghost: "transparent", danger: color.surface2 }[variant];
  const ink = { primary: color.onAccent, secondary: color.text, ghost: color.accent, danger: color.danger }[variant];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: background, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        variant === "ghost" && { paddingHorizontal: space.xs },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={ink} />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color={ink} /> : null}
          <T size="base" weight="700" style={{ color: ink }}>
            {label}
          </T>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const color = usePalette();
  return <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }, style]}>{children}</View>;
}

export function Row({ children, style, gap = space.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[{ flexDirection: "row", alignItems: "center", gap }, style]}>{children}</View>;
}

export function CardImage({ image, width, quality = "low" }: { image?: string; width: number; quality?: "low" | "high" }) {
  const color = usePalette();
  const uri = imageUrl(image, quality);
  const height = width * CARD_RATIO;
  return (
    <View style={[styles.cardImg, { width, height, borderRadius: Math.max(4, width * 0.05), backgroundColor: color.surface2, borderWidth: 1, borderColor: color.border }]}>
      {uri ? (
        <Image source={{ uri }} style={{ width, height }} contentFit="cover" transition={150} accessibilityIgnoresInvertColors />
      ) : (
        <Ionicons name="image-outline" size={Math.min(32, width / 3)} color={color.textMuted} />
      )}
    </View>
  );
}

export function Field({ label, style, ...props }: { label?: string; style?: StyleProp<TextStyle> } & TextInputProps) {
  const color = usePalette();
  return (
    <View style={{ gap: space.xxs }}>
      {label ? (
        <T size="xs" muted>
          {label}
        </T>
      ) : null}
      <TextInput
        placeholderTextColor={color.textMuted}
        selectionColor={color.accent}
        accessibilityLabel={label ?? props.placeholder}
        style={[styles.input, { borderColor: color.borderInput, backgroundColor: color.surface, color: color.text }, props.multiline ? { minHeight: 88, textAlignVertical: "top", paddingVertical: space.sm } : null, style]}
        {...props}
      />
    </View>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label?: string;
}) {
  const color = usePalette();
  return (
    <View style={{ gap: space.xxs }}>
      {label ? (
        <T size="xs" muted>
          {label}
        </T>
      ) : null}
      <View style={[styles.seg, { backgroundColor: color.surface2 }]} accessibilityRole="radiogroup">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              style={[styles.segItem, selected && { backgroundColor: color.accent }]}
            >
              <T size="sm" weight="600" lines={1} style={{ color: selected ? color.onAccent : color.text }}>
                {option.label}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Stepper({ value, onChange, min = 1, label }: { value: number; onChange: (value: number) => void; min?: number; label?: string }) {
  const color = usePalette();
  return (
    <View style={{ gap: space.xxs }}>
      {label ? (
        <T size="xs" muted>
          {label}
        </T>
      ) : null}
      <Row gap={space.xs}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Decrease"
          disabled={value <= min}
          onPress={() => onChange(value - 1)}
          style={[styles.stepBtn, { backgroundColor: color.surface2 }, value <= min && { opacity: 0.4 }]}
        >
          <Ionicons name="remove" size={20} color={color.text} />
        </Pressable>
        <T size="lg" style={{ minWidth: 32 }} align="center">
          {value}
        </T>
          <Pressable accessibilityRole="button" accessibilityLabel="Increase" onPress={() => onChange(value + 1)} style={[styles.stepBtn, { backgroundColor: color.surface2 }]}>
          <Ionicons name="add" size={20} color={color.text} />
        </Pressable>
      </Row>
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body: string; action?: ReactNode }) {
  const color = usePalette();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: color.surface2 }]}>
        <Ionicons name={icon} size={30} color={color.accent} />
      </View>
      <T size="lg" align="center">
        {title}
      </T>
      <T muted align="center">
        {body}
      </T>
      {action}
    </View>
  );
}

export function Change({ amount, percent, size = "sm" }: { amount?: string; percent: number; size?: Size }) {
  const color = usePalette();
  if (Math.abs(percent) < 0.05) {
    return (
      <T size={size} muted>
        no change
      </T>
    );
  }
  const up = percent >= 0;
  return (
    <Row gap={2}>
      <Ionicons name={up ? "caret-up" : "caret-down"} size={12} color={up ? color.success : color.danger} />
      <T size={size} tone={up ? "up" : "down"} weight="600">
        {amount ? `${amount} ` : ""}({up ? "+" : ""}
        {percent.toFixed(1)}%)
      </T>
    </Row>
  );
}

export function Header({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <Row style={{ justifyContent: "space-between", marginBottom: space.xs }}>
      <T size="xl">{title}</T>
      {right}
    </Row>
  );
}

export function IconButton({ icon, label, onPress, active }: { icon: IconName; label: string; onPress?: () => void; active?: boolean }) {
  const color = usePalette();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={styles.iconBtn}>
      <Ionicons name={icon} size={22} color={active ? color.accent : color.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  scrollBody: { padding: space.md, gap: space.md, paddingBottom: space.xxl },
  btn: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
  },
  card: {
    backgroundColor: color.surface,
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.sm,
    borderWidth: 1,
    borderColor: color.border,
  },
  cardImg: { backgroundColor: color.surface2, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.borderInput,
    backgroundColor: color.surface,
    color: color.text,
    paddingHorizontal: space.md,
    fontSize: 16,
  },
  seg: { flexDirection: "row", backgroundColor: color.surface2, borderRadius: radius.md, padding: 3, gap: 3 },
  segItem: { flex: 1, minHeight: 40, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  stepBtn: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: color.surface2, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", gap: space.sm, paddingVertical: space.xxl, paddingHorizontal: space.lg },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: color.surface2, alignItems: "center", justifyContent: "center" },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
});
