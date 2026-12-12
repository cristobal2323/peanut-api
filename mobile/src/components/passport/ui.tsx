import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { fonts, springs, useAppTheme, type Palette } from "../../theme";
import { haptics } from "../../lib/haptics";

export type IconName = React.ComponentProps<
  typeof MaterialCommunityIcons
>["name"];

/** Small uppercase monospace label used for data captions. */
export const Mono = ({
  children,
  color,
  style,
}: {
  children: React.ReactNode;
  color: string;
  style?: StyleProp<TextStyle>;
}) => <Text style={[styles.mono, { color }, style]}>{children}</Text>;

type ButtonVariant =
  "action" | "accent" | "outline" | "danger" | "safe" | "onInk";

const buttonColors = (variant: ButtonVariant, c: Palette) => {
  switch (variant) {
    case "accent":
      return { bg: c.trufa, fg: c.onTrufa, border: c.trufa };
    case "outline":
      return { bg: "transparent", fg: c.ink, border: c.rule };
    case "danger":
      return { bg: "transparent", fg: c.lost, border: c.lost };
    case "safe":
      return { bg: c.safe, fg: "#FFFFFF", border: c.safe };
    case "onInk":
      return { bg: "transparent", fg: c.onPanel, border: c.panelRule };
    default:
      return { bg: c.action, fg: c.onAction, border: c.action };
  }
};

/** Primary control. Springs down slightly while pressed and gives a light tap. */
export const Button = ({
  label,
  icon,
  onPress,
  variant = "action",
  disabled,
  loading,
  style,
}: {
  label: string;
  icon?: IconName;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) => {
  const { c } = useAppTheme();
  const scale = useSharedValue(1);
  const colors = buttonColors(variant, c);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const off = disabled || loading;

  return (
    <Animated.View style={[animated, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !!off, busy: !!loading }}
        disabled={off}
        onPressIn={() => scale.set(withSpring(0.97, springs.snappy))}
        onPressOut={() => scale.set(withSpring(1, springs.snappy))}
        onPress={() => {
          haptics.tap();
          onPress?.();
        }}
        style={[
          styles.button,
          {
            backgroundColor: colors.bg,
            borderColor: colors.border,
            opacity: off ? 0.55 : 1,
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator color={colors.fg} />
        ) : (
          icon && (
            <MaterialCommunityIcons name={icon} size={20} color={colors.fg} />
          )
        )}
        <Text
          style={[styles.buttonText, { color: colors.fg }]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
};

/** Round 44pt icon button. "glass" sits on photos and camera, "paper" on pages. */
export const CircleButton = ({
  icon,
  label,
  onPress,
  tone = "paper",
  color,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  tone?: "paper" | "glass" | "line";
  color?: string;
  disabled?: boolean;
}) => {
  const { c } = useAppTheme();
  const bg =
    tone === "glass"
      ? "rgba(23,18,14,0.55)"
      : tone === "line"
        ? "transparent"
        : c.paperRaised;
  const fg = color ?? (tone === "glass" ? "#F3EEE4" : c.ink);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [
        styles.circle,
        {
          backgroundColor: bg,
          borderColor: tone === "line" ? c.rule : "transparent",
          opacity: pressed || disabled ? 0.6 : 1,
        },
      ]}
    >
      <MaterialCommunityIcons name={icon} size={22} color={fg} />
    </Pressable>
  );
};

/** Top bar for pushed screens: back button, mono title, optional right slot. */
export const TopBar = ({
  title,
  onBack,
  backIcon = "arrow-left",
  right,
  color,
  modal,
}: {
  title?: string;
  onBack: () => void;
  backIcon?: IconName;
  right?: React.ReactNode;
  color?: string;
  /** Screen is presented as a modal: on iOS the sheet already sits below the status bar. */
  modal?: boolean;
}) => {
  const insets = useSafeAreaInsets();
  const { c } = useAppTheme();
  const top = modal && Platform.OS === "ios" ? 16 : insets.top + 8;
  return (
    <View style={[styles.topBar, { paddingTop: top }]}>
      <CircleButton
        icon={backIcon}
        label={backIcon === "close" ? "Cerrar" : "Volver"}
        onPress={onBack}
        tone="line"
        color={color}
      />
      {!!title && (
        <Mono color={color ?? c.inkMuted}>{title.toUpperCase()}</Mono>
      )}
      <View style={styles.topBarRight}>{right}</View>
    </View>
  );
};

/** Caption + value pair in the passport's data grid. */
export const DataField = ({
  label,
  value,
  width = "50%",
}: {
  label: string;
  value: string;
  width?: ViewStyle["width"];
}) => {
  const { c } = useAppTheme();
  return (
    <View style={{ width, paddingVertical: 12 }}>
      <Mono color={c.inkFaint}>{label.toUpperCase()}</Mono>
      <Text style={[styles.fieldValue, { color: c.ink }]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
};

/** Row that leads somewhere: icon, title, caption, arrow. */
export const NavRow = ({
  icon,
  iconColor,
  title,
  subtitle,
  onPress,
  onInk,
}: {
  icon: IconName;
  iconColor?: string;
  title: string;
  subtitle?: string;
  onPress: () => void;
  onInk?: boolean;
}) => {
  const { c } = useAppTheme();
  const fg = onInk ? c.onPanel : c.ink;
  const faint = onInk ? c.onPanelMuted : c.inkFaint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.navRow,
        {
          borderColor: onInk ? c.panelRule : c.rule,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <MaterialCommunityIcons
        name={icon}
        size={26}
        color={iconColor ?? c.trufa}
      />
      <View style={styles.navRowText}>
        <Text style={[styles.navRowTitle, { color: fg }]}>{title}</Text>
        {!!subtitle && (
          <Text
            style={[
              styles.navRowSub,
              { color: onInk ? c.onPanelMuted : c.inkMuted },
            ]}
          >
            {subtitle}
          </Text>
        )}
      </View>
      <MaterialCommunityIcons name="arrow-right" size={20} color={faint} />
    </Pressable>
  );
};

/** Filter chip: inverts to ink when selected. */
export const Chip = ({
  label,
  active,
  onPress,
  icon,
  disabled,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  icon?: IconName;
  disabled?: boolean;
}) => {
  const { c } = useAppTheme();
  const fg = active ? c.onAction : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={() => {
        haptics.selection();
        onPress?.();
      }}
      style={[
        styles.chip,
        {
          backgroundColor: active ? c.action : "transparent",
          borderColor: active ? c.action : c.rule,
          opacity: disabled ? 0.4 : 1,
        },
      ]}
    >
      {icon && <MaterialCommunityIcons name={icon} size={15} color={fg} />}
      <Text style={[styles.chipText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
};

/** Quiet empty state: a faint mark and one line of text. */
export const EmptyNote = ({
  icon,
  message,
}: {
  icon: IconName;
  message: string;
}) => {
  const { c } = useAppTheme();
  return (
    <View style={styles.emptyNote}>
      <MaterialCommunityIcons name={icon} size={34} color={c.inkFaint} />
      <Text style={[styles.emptyNoteText, { color: c.inkMuted }]}>
        {message}
      </Text>
    </View>
  );
};

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Confidence dial: the ring fills and the number counts up to `value` (0-100). */
export const ConfidenceDial = ({
  value,
  size = 180,
  color,
  caption,
  hideValue,
}: {
  value: number;
  size?: number;
  color: string;
  caption?: string;
  /** Only draw the ring (when something else sits in the centre). */
  hideValue?: boolean;
}) => {
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const r = 86;
  const circumference = 2 * Math.PI * r;
  const progress = useSharedValue(reduced ? value / 100 : 0);
  const [counted, setCounted] = useState(0);
  const shown = reduced ? value : counted;

  useEffect(() => {
    if (reduced) {
      progress.value = value / 100;
      return;
    }
    if (hideValue) {
      progress.value = withDelay(
        250,
        withTiming(value / 100, {
          duration: 1100,
          easing: Easing.out(Easing.cubic),
        }),
      );
      return;
    }
    progress.value = withDelay(
      250,
      withTiming(value / 100, {
        duration: 1100,
        easing: Easing.out(Easing.cubic),
      }),
    );
    const start = Date.now() + 250;
    const timer = setInterval(() => {
      const t = Math.min(1, Math.max(0, (Date.now() - start) / 1100));
      setCounted(Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t >= 1) clearInterval(timer);
    }, 33);
    return () => clearInterval(timer);
  }, [value, reduced, hideValue, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.value),
  }));

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityLabel={`${value}% ${caption ?? ""}`}
    >
      <Svg width={size} height={size} viewBox="0 0 200 200">
        <Circle
          cx={100}
          cy={100}
          r={r}
          stroke={c.rule}
          strokeWidth={3}
          fill="none"
        />
        <AnimatedCircle
          cx={100}
          cy={100}
          r={r}
          stroke={color}
          strokeWidth={5}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={[circumference, circumference]}
          animatedProps={animatedProps}
          transform="rotate(-90 100 100)"
        />
      </Svg>
      {!hideValue && (
        <View style={styles.dialCenter} pointerEvents="none">
          <Text style={[styles.dialValue, { color: c.ink }]}>
            {shown}
            <Text style={styles.dialPercent}>%</Text>
          </Text>
          {!!caption && <Mono color={c.inkFaint}>{caption.toUpperCase()}</Mono>}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  chipText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
  emptyNote: {
    alignItems: "center",
    paddingVertical: 56,
    paddingHorizontal: 24,
    gap: 12,
  },
  emptyNoteText: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
  },
  mono: { fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4 },
  button: {
    height: 56,
    borderRadius: 18,
    borderWidth: 1.5,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  buttonText: { fontFamily: fonts.heading, fontSize: 16 },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  topBarRight: {
    minWidth: 44,
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
  fieldValue: { fontFamily: fonts.bodySemiBold, fontSize: 16, marginTop: 3 },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    minHeight: 76,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  navRowText: { flex: 1 },
  navRowTitle: { fontFamily: fonts.heading, fontSize: 18 },
  navRowSub: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  dialCenter: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  dialValue: { fontFamily: fonts.mono, fontSize: 52, lineHeight: 58 },
  dialPercent: { fontSize: 22 },
});
