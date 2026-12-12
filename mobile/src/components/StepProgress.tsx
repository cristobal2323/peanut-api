import React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "react-native-paper";
import Animated, {
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { fonts, useAppTheme } from "../theme";

type Props = {
  variant?: "bar" | "stepped";
  current: number;
  total: number;
  labels?: string[];
};

export function StepProgress({
  variant = "bar",
  current,
  total,
  labels,
}: Props) {
  const { c } = useAppTheme();
  if (variant === "stepped") {
    return (
      <View style={styles.steppedWrap}>
        <View style={styles.steppedRow}>
          {Array.from({ length: total }).map((_, i) => {
            const filled = i < current;
            return (
              <View
                key={i}
                style={[
                  styles.steppedBar,
                  { backgroundColor: filled ? c.trufa : c.rule },
                ]}
              />
            );
          })}
        </View>
        {labels && labels.length === total && (
          <View style={styles.labelsRow}>
            {labels.map((l, i) => {
              const active = i < current;
              return (
                <Text
                  key={i}
                  style={[
                    styles.label,
                    { color: active ? c.trufaDeep : c.inkFaint },
                  ]}
                >
                  {l.toUpperCase()}
                </Text>
              );
            })}
          </View>
        )}
      </View>
    );
  }

  // bar variant
  const pct = Math.min(100, Math.max(0, (current / total) * 100));
  return <BarProgress pct={pct} />;
}

function BarProgress({ pct }: { pct: number }) {
  const { c } = useAppTheme();
  const animatedStyle = useAnimatedStyle(() => ({
    width: withTiming(`${pct}%`, { duration: 300 }),
  }));

  return (
    <View style={[styles.barTrack, { backgroundColor: c.rule }]}>
      <Animated.View
        style={[styles.barFill, { backgroundColor: c.trufa }, animatedStyle]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Bar variant
  barTrack: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 2,
  },
  // Stepped variant
  steppedWrap: {
    gap: 8,
  },
  steppedRow: {
    flexDirection: "row",
    gap: 6,
  },
  steppedBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  labelsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  label: {
    fontFamily: fonts.mono,
    fontSize: 9,
    letterSpacing: 1.2,
    flex: 1,
    textAlign: "center",
  },
});
