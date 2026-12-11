import React, { useEffect } from "react";
import { StyleSheet, Text } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from "react-native-reanimated";
import { fonts, springs } from "../../theme";

type Props = {
  label: string;
  color: string;
  /** Re-plays the landing animation when it changes. */
  landKey?: string | number;
  delay?: number;
};

/** Rubber-stamp status mark (PERDIDO / SEGURO / ...). */
export const Stamp = ({ label, color, landKey, delay = 320 }: Props) => {
  const reduced = useReducedMotion();
  const t = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      t.value = 1;
      return;
    }
    t.value = 0;
    t.value = withDelay(delay, withSpring(1, springs.playful));
  }, [landKey, reduced, delay, t]);

  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, t.value * 2),
    transform: [{ rotate: "-6deg" }, { scale: 1.9 - 0.9 * t.value }],
  }));

  return (
    <Animated.View style={[styles.box, { borderColor: color }, style]}>
      <Text style={[styles.text, { color }]}>{label.toUpperCase()}</Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  box: {
    alignSelf: "flex-start",
    borderWidth: 1.5,
    borderRadius: 5,
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 3,
  },
  text: {
    fontFamily: fonts.monoMedium,
    fontSize: 10.5,
    letterSpacing: 1.5,
  },
});
