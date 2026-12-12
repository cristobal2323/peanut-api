import React, { useEffect } from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "react-native-paper";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withDelay,
} from "react-native-reanimated";
import { fonts, palettes, spacing, useAppTheme, type Palette } from "../theme";

type Props = {
  value: number; // 0..100
  showScore?: boolean;
  height?: number;
};

/**
 * Returns the color band for a confidence percentage:
 * ≥80 green, ≥60 orange, <60 red. Pass the active palette (`useAppTheme().c`)
 * to follow the theme; it defaults to the light one.
 */
export function getConfidenceColor(
  value: number,
  palette: Palette = palettes.light,
): string {
  if (value >= 80) return palette.safe;
  if (value >= 60) return palette.trufa;
  return palette.lost;
}

export function ConfidenceBar({ value, showScore = true, height = 12 }: Props) {
  const { c } = useAppTheme();
  const progress = useSharedValue(0);
  const color = getConfidenceColor(value, c);

  useEffect(() => {
    progress.value = withDelay(100, withTiming(value, { duration: 800 }));
  }, [value]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${progress.value}%`,
    backgroundColor: color,
  }));

  return (
    <View style={styles.wrap}>
      {showScore && (
        <View style={styles.scoreRow}>
          <Text style={[styles.scoreLabel, { color: c.inkMuted }]}>
            Confianza
          </Text>
          <Text style={[styles.scoreValue, { color }]}>{value}%</Text>
        </View>
      )}
      <View
        style={[
          styles.track,
          { backgroundColor: c.paperSunk, height, borderRadius: height / 2 },
        ]}
      >
        <Animated.View
          style={[styles.fill, fillStyle, { borderRadius: height / 2 }]}
        />
      </View>
    </View>
  );
}

/** Circular score display (used in MatchResult). */
export function ScoreCircle({
  value,
  size = 80,
}: {
  value: number;
  size?: number;
}) {
  const { c } = useAppTheme();
  const color = getConfidenceColor(value, c);
  return (
    <View
      style={[
        circleStyles.outer,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: color,
        },
      ]}
    >
      <Text style={[circleStyles.value, { color, fontSize: size * 0.32 }]}>
        {value}
      </Text>
      <Text style={[circleStyles.percent, { color }]}>%</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.sm,
  },
  scoreRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  scoreLabel: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  scoreValue: {
    fontFamily: fonts.monoMedium,
    fontSize: 18,
  },
  track: {
    overflow: "hidden",
  },
  fill: {
    height: "100%",
  },
});

const circleStyles = StyleSheet.create({
  outer: {
    borderWidth: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  value: {
    fontFamily: fonts.monoMedium,
    lineHeight: undefined,
  },
  percent: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    marginTop: -2,
  },
});
