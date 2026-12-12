import React, { ReactNode, useState } from "react";
import {
  View,
  StyleSheet,
  TextInput,
  TextInputProps,
  Pressable,
  ViewStyle,
} from "react-native";
import { Text } from "react-native-paper";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fonts, spacing, useAppTheme } from "../theme";

type Props = TextInputProps & {
  label?: string;
  required?: boolean;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  rightAccessory?: ReactNode;
  error?: string;
  helper?: string;
  multiline?: boolean;
  containerStyle?: ViewStyle;
  onIconPress?: () => void;
};

export function FormField({
  label,
  required,
  icon,
  rightAccessory,
  error,
  helper,
  multiline,
  containerStyle,
  onIconPress,
  ...inputProps
}: Props) {
  const { c } = useAppTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.wrap, containerStyle]}>
      {label && (
        <Text style={[styles.label, { color: c.inkMuted }]}>
          {label.toUpperCase()}
          {required && <Text style={{ color: c.lost }}> *</Text>}
        </Text>
      )}

      <View
        style={[
          styles.inputBox,
          {
            backgroundColor: c.paperRaised,
            borderColor: error ? c.lost : focused ? c.ink : c.rule,
          },
          multiline && styles.inputBoxMultiline,
        ]}
      >
        {icon && (
          <Pressable onPress={onIconPress} disabled={!onIconPress}>
            <MaterialCommunityIcons
              name={icon}
              size={20}
              color={focused ? c.ink : c.inkFaint}
            />
          </Pressable>
        )}
        <TextInput
          {...inputProps}
          multiline={multiline}
          placeholderTextColor={c.inkFaint}
          selectionColor={c.trufa}
          style={[
            styles.input,
            { color: c.ink },
            multiline && styles.inputMultiline,
            inputProps.style,
          ]}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
        />
        {rightAccessory}
      </View>

      {error && <Text style={[styles.error, { color: c.lost }]}>{error}</Text>}
      {!error && helper && (
        <Text style={[styles.helper, { color: c.inkMuted }]}>{helper}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  label: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
  },
  inputBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm + 2,
    borderRadius: 16,
    paddingHorizontal: spacing.md,
    height: 56,
    borderWidth: 1.5,
  },
  inputBoxMultiline: {
    height: undefined,
    minHeight: 120,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    alignItems: "flex-start",
  },
  input: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    paddingVertical: 0,
  },
  inputMultiline: {
    textAlignVertical: "top",
    minHeight: 80,
  },
  error: {
    fontFamily: fonts.body,
    fontSize: 12,
  },
  helper: {
    fontFamily: fonts.body,
    fontSize: 12,
  },
});
