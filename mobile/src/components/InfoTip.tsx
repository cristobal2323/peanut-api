import React, { ReactNode } from "react";
import { View, StyleSheet, ViewStyle } from "react-native";
import { Text } from "react-native-paper";
import { fonts, useAppTheme, type Palette } from "../theme";

export type InfoTipTone = "orange" | "blue" | "red" | "green" | "purple";

type Props = {
  tone?: InfoTipTone;
  /** Kept for callers; the redesigned note no longer draws emoji. */
  emoji?: string;
  title?: string;
  children?: ReactNode;
  body?: string;
  style?: ViewStyle;
};

const TONES: Record<InfoTipTone, keyof Palette> = {
  orange: "trufa",
  blue: "found",
  red: "lost",
  green: "safe",
  purple: "inkMuted",
};

/** Quiet note: a coloured rule on the left, title and body in ink. */
export function InfoTip({
  tone = "orange",
  title,
  body,
  children,
  style,
}: Props) {
  const { c } = useAppTheme();
  return (
    <View style={[styles.tip, { borderLeftColor: c[TONES[tone]] }, style]}>
      {title && <Text style={[styles.title, { color: c.ink }]}>{title}</Text>}
      {body && <Text style={[styles.body, { color: c.inkMuted }]}>{body}</Text>}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tip: {
    borderLeftWidth: 3,
    paddingLeft: 14,
    paddingVertical: 6,
    gap: 4,
  },
  title: {
    fontFamily: fonts.heading,
    fontSize: 15,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
});
