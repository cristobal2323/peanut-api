import React, { ReactNode } from "react";
import { View, StyleSheet, Pressable, ViewStyle } from "react-native";
import { Text } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fonts, useAppTheme } from "../theme";

/** Overlay variant sits on a photo: light ink on a dark scrim in both themes. */
const ON_PHOTO = "#F3EEE4";

type Variant = "default" | "overlay";

type Props = {
  title?: string;
  variant?: Variant;
  right?: ReactNode;
  onBack?: () => void;
  showBack?: boolean;
  style?: ViewStyle;
};

/** Top bar of pushed screens: round back button and a mono caption. */
export function ScreenHeader({
  title,
  variant = "default",
  right,
  onBack,
  showBack = true,
  style,
}: Props) {
  const { c } = useAppTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isOverlay = variant === "overlay";

  const back = () => {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
  };

  return (
    <View
      style={[
        styles.header,
        isOverlay ? styles.overlayHeader : { backgroundColor: c.paper },
        { paddingTop: insets.top + 8 },
        style,
      ]}
    >
      <View style={styles.leftSlot}>
        {showBack && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Volver"
            style={({ pressed }) => [
              styles.iconButton,
              isOverlay ? styles.iconButtonOverlay : { borderColor: c.rule },
              pressed && styles.pressed,
            ]}
            onPress={back}
            hitSlop={6}
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={22}
              color={isOverlay ? ON_PHOTO : c.ink}
            />
          </Pressable>
        )}
      </View>

      <View style={styles.titleSlot}>
        {title && (
          <Text
            style={[styles.title, { color: isOverlay ? ON_PHOTO : c.inkMuted }]}
            numberOfLines={1}
          >
            {title.toUpperCase()}
          </Text>
        )}
      </View>

      <View style={styles.rightSlot}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 8,
    minHeight: 56,
  },
  overlayHeader: {
    backgroundColor: "transparent",
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    zIndex: 10,
  },
  leftSlot: {
    width: 48,
    alignItems: "flex-start",
  },
  titleSlot: {
    flex: 1,
    alignItems: "center",
  },
  rightSlot: {
    minWidth: 48,
    alignItems: "flex-end",
  },
  title: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  iconButtonOverlay: {
    backgroundColor: "rgba(23,18,14,0.55)",
    borderColor: "transparent",
  },
  pressed: { opacity: 0.6 },
});
