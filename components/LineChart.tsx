import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { usePalette } from "../lib/theme-context";

export function LineChart({ values, height = 140 }: { values: number[]; height?: number }) {
  const color = usePalette();
  const [width, setWidth] = useState(0);
  const series = values.length === 1 ? [values[0], values[0]] : values;
  const min = Math.min(...series);
  const max = Math.max(...series);
  const span = max - min || Math.max(1, max * 0.1);
  const base = max === min ? min - span / 2 : min;
  const points = series.map((value, index) => [
    6 + (index / Math.max(1, series.length - 1)) * (width - 12),
    6 + (1 - (value - base) / span) * (height - 12),
  ]);
  const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  const fill = `${line} L${last?.[0] ?? 0},${height} L${points[0]?.[0] ?? 0},${height} Z`;
  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ height }} accessibilityLabel="Value over time chart">
      {width > 0 && last ? (
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={color.accent} stopOpacity={0.35} />
              <Stop offset="1" stopColor={color.accent} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={fill} fill="url(#fill)" />
          <Path d={line} stroke={color.accent} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={last[0]} cy={last[1]} r={4} fill={color.accent} />
        </Svg>
      ) : null}
    </View>
  );
}
