import React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fonts, spacing, useAppTheme } from "../theme";

type Props = {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  message: string;
};

export const EmptyState: React.FC<Props> = ({ icon, message }) => {
  const { c } = useAppTheme();
  return (
    <View style={styles.container}>
      <MaterialCommunityIcons name={icon} size={34} color={c.inkFaint} />
      <Text variant="bodyLarge" style={[styles.message, { color: c.inkMuted }]}>
        {message}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
  },
  message: {
    textAlign: "center",
    fontFamily: fonts.body,
  },
});
