import React, { ReactNode } from "react";
import { View, StyleSheet, ViewStyle, Pressable } from "react-native";
import { Text } from "react-native-paper";
import { fonts, spacing, useAppTheme } from "../theme";

type Props = {
  children: ReactNode;
  title?: string;
  rightLabel?: string;
  onRightPress?: () => void;
  style?: ViewStyle;
  padding?: number;
};

export function SectionCard({
  children,
  title,
  rightLabel,
  onRightPress,
  style,
  padding = spacing.lg,
}: Props) {
  const { c } = useAppTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.paperRaised, borderColor: c.rule, padding },
        style,
      ]}
    >
      {title && (
        <View style={styles.header}>
          <Text style={[styles.title, { color: c.trufaDeep }]}>
            {title.toUpperCase()}
          </Text>
          {rightLabel && (
            <Pressable onPress={onRightPress}>
              <Text style={[styles.rightLabel, { color: c.ink }]}>
                {rightLabel}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
  },
  rightLabel: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    textDecorationLine: "underline",
  },
});
