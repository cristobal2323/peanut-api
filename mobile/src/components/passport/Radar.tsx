import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

type Props = { size: number; ringColor: string; accent: string; dotColor: string; pings: number };

// Fixed, decorative positions (the radar is not a map).
const SPOTS: [number, number][] = [
  [104, 96],
  [212, 196],
  [84, 212],
];

/** Decorative radar: concentric rings, a slow sweep and one pulse per nearby report (max 3). */
export const Radar = ({ size, ringColor, accent, dotColor, pings }: Props) => {
  const reduced = useReducedMotion();
  const turn = useSharedValue(0);
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    turn.value = withRepeat(withTiming(1, { duration: 6000, easing: Easing.linear }), -1);
    pulse.value = withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1);
    return () => {
      cancelAnimation(turn);
      cancelAnimation(pulse);
    };
  }, [reduced, turn, pulse]);

  const sweepStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 360}deg` }] }));
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - pulse.value),
    transform: [{ scale: 1 + 2.4 * pulse.value }],
  }));

  const k = size / 300;
  const shown = SPOTS.slice(0, Math.min(3, Math.max(0, pings)));

  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 300 300">
        {[44, 82, 120, 148].map((r) => (
          <Circle key={r} cx={150} cy={150} r={r} stroke={ringColor} strokeWidth={1} fill="none" />
        ))}
        <Circle cx={150} cy={150} r={5} fill={dotColor} />
      </Svg>
      {!reduced && (
        <Animated.View style={[StyleSheet.absoluteFill, sweepStyle]}>
          <Svg width={size} height={size} viewBox="0 0 300 300">
            <Path d="M150 150L150 2A148 148 0 0 1 254 45Z" fill={accent} opacity={0.14} />
          </Svg>
        </Animated.View>
      )}
      {shown.map(([x, y], i) => (
        <View key={i} style={[styles.spot, { left: x * k - 5, top: y * k - 5 }]}>
          <Animated.View style={[styles.dot, { backgroundColor: accent }, pulseStyle]} />
          <View style={[styles.dot, { backgroundColor: accent }]} />
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  spot: { position: "absolute", width: 10, height: 10 },
  dot: { position: "absolute", width: 10, height: 10, borderRadius: 5 },
});
