import React from "react";
import { View, StyleSheet, ViewStyle } from "react-native";
import { Text } from "react-native-paper";
import { fonts, useAppTheme, type Palette } from "../theme";

export type StatusVariant = "safe" | "lost" | "found" | "match" | "sighting";
export type StatusSize = "sm" | "md" | "lg";

type Props = {
  variant: StatusVariant;
  size?: StatusSize;
  label?: string;
  style?: ViewStyle;
};

const VARIANT_STYLES: Record<
  StatusVariant,
  { fg: keyof Palette; defaultLabel: string }
> = {
  safe: { fg: "safe", defaultLabel: "Seguro" },
  lost: { fg: "lost", defaultLabel: "Perdido" },
  found: { fg: "found", defaultLabel: "Encontrado" },
  match: { fg: "trufaDeep", defaultLabel: "Coincidencia" },
  sighting: { fg: "trufaDeep", defaultLabel: "Avistado" },
};

const SIZE_STYLES: Record<
  StatusSize,
  { paddingV: number; paddingH: number; fontSize: number }
> = {
  sm: { paddingV: 3, paddingH: 7, fontSize: 9 },
  md: { paddingV: 4, paddingH: 9, fontSize: 10 },
  lg: { paddingV: 5, paddingH: 11, fontSize: 11 },
};

/** Status as a small ink stamp: outlined, mono, uppercase, on paper. */
export function StatusBadge({ variant, size = "md", label, style }: Props) {
  const { c } = useAppTheme();
  const v = VARIANT_STYLES[variant];
  const fg = c[v.fg];
  const s = SIZE_STYLES[size];
  return (
    <View
      style={[
        styles.badge,
        {
          borderColor: fg,
          backgroundColor: c.paperRaised,
          paddingVertical: s.paddingV,
          paddingHorizontal: s.paddingH,
        },
        style,
      ]}
    >
      <Text style={[styles.text, { color: fg, fontSize: s.fontSize }]}>
        {(label ?? v.defaultLabel).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: 6,
    borderWidth: 1.5,
    alignSelf: "flex-start",
  },
  text: {
    fontFamily: fonts.monoMedium,
    letterSpacing: 1.4,
  },
});
