import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFormikContext } from "formik";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeInDown,
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  withSpring,
} from "react-native-reanimated";
import { fonts, springs, useAppTheme } from "../../theme";
import { haptics } from "../../lib/haptics";
import { usePreferencesStore } from "../../store/preferences";
import { useTranslation } from "../../i18n";
import { NosePrint } from "./NosePrint";
import { CircleButton, Mono, type IconName } from "./ui";

type FieldProps = Omit<TextInputProps, "style"> & {
  label: string;
  error?: string;
  /** Hides the text and adds a show/hide control. */
  secure?: boolean;
  icon?: IconName;
};

/** Text field: mono caption, paper box, ink border on focus, red on error. */
export const Field = ({
  label,
  error,
  secure,
  icon,
  onFocus,
  onBlur,
  ...rest
}: FieldProps) => {
  const { c } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const border = error ? c.lost : focused ? c.ink : c.rule;

  return (
    <View style={styles.field}>
      <Mono color={error ? c.lost : c.inkMuted}>{label.toUpperCase()}</Mono>
      <View
        style={[
          styles.fieldBox,
          { backgroundColor: c.paperRaised, borderColor: border },
        ]}
      >
        {icon && (
          <MaterialCommunityIcons name={icon} size={20} color={c.inkFaint} />
        )}
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={c.inkFaint}
          selectionColor={c.trufa}
          autoCapitalize="none"
          secureTextEntry={secure && !visible}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.fieldInput, { color: c.ink }]}
          {...rest}
        />
        {secure && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              visible ? "Ocultar contraseña" : "Mostrar contraseña"
            }
            hitSlop={12}
            onPress={() => setVisible((v) => !v)}
          >
            <MaterialCommunityIcons
              name={visible ? "eye-off-outline" : "eye-outline"}
              size={22}
              color={c.inkMuted}
            />
          </Pressable>
        )}
      </View>
      {!!error && (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.fieldError, { color: c.lost }]}
        >
          {error}
        </Text>
      )}
    </View>
  );
};

/** `Field` wired to the surrounding Formik form by field name. */
export const FormikField = ({
  name,
  ...rest
}: Omit<FieldProps, "value" | "onChangeText" | "error"> & { name: string }) => {
  const { values, handleChange, handleBlur, errors, touched } =
    useFormikContext<Record<string, string>>();
  const error =
    touched?.[name] && errors?.[name] ? String(errors[name]) : undefined;
  return (
    <Field
      value={values?.[name] ?? ""}
      onChangeText={handleChange(name)}
      onBlur={handleBlur(name)}
      error={error}
      {...rest}
    />
  );
};

/** On/off switch: the thumb springs across and the track turns amber. */
export const Switch = ({
  value,
  onValueChange,
  label,
  disabled,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) => {
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const progress = useDerivedValue(() =>
    reduced ? (value ? 1 : 0) : withSpring(value ? 1 : 0, springs.snappy),
  );
  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [c.paperSunk, c.trufa],
    ),
  }));
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: 3 + progress.value * 22 }],
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={10}
      onPress={() => {
        haptics.selection();
        onValueChange(!value);
      }}
      style={{ opacity: disabled ? 0.5 : 1 }}
    >
      <Animated.View style={[styles.track, { borderColor: c.rule }, track]}>
        <Animated.View
          style={[styles.thumb, { backgroundColor: c.paperRaised }, thumb]}
        />
      </Animated.View>
    </Pressable>
  );
};

/** ES / EN language switch. */
export const LangSwitch = () => {
  const { c } = useAppTheme();
  const { locale } = useTranslation();
  const setLocale = usePreferencesStore((s) => s.setLocale);
  return (
    <View style={[styles.lang, { borderColor: c.rule }]}>
      {(["es", "en"] as const).map((code) => {
        const active = locale === code;
        return (
          <Pressable
            key={code}
            accessibilityRole="button"
            accessibilityLabel={code === "es" ? "Español" : "English"}
            accessibilityState={{ selected: active }}
            hitSlop={{ top: 8, bottom: 8 }}
            onPress={() => {
              if (active) return;
              haptics.selection();
              setLocale(code);
            }}
            style={[
              styles.langPill,
              { backgroundColor: active ? c.action : "transparent" },
            ]}
          >
            <Text
              style={[
                styles.langText,
                { color: active ? c.onAction : c.inkMuted },
              ]}
            >
              {code.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
};

/**
 * Frame for the sign-in screens: brand line, language switch, a faint nose
 * print in the corner, serif title, then the form.
 */
export const AuthScaffold = ({
  title,
  subtitle,
  caption,
  onBack,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  /** Mono line above the title. */
  caption: string;
  onBack?: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) => {
  const { c } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const enter = (delay: number) =>
    reduced ? undefined : FadeInDown.delay(delay).springify().damping(18);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.screen, { backgroundColor: c.paper }]}
    >
      <View style={styles.motif} pointerEvents="none">
        <NosePrint seed={7} size={340} color={c.rule} rings={9} />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          {
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 28,
          },
        ]}
      >
        <View style={styles.brandRow}>
          {onBack ? (
            <CircleButton
              icon="arrow-left"
              label="Volver"
              tone="line"
              onPress={onBack}
            />
          ) : (
            <View style={styles.brand}>
              <View style={[styles.brandDot, { backgroundColor: c.trufa }]} />
              <Text style={[styles.brandText, { color: c.ink }]}>Trufa ID</Text>
            </View>
          )}
          <LangSwitch />
        </View>

        <Animated.View entering={enter(0)} style={styles.heading}>
          <Mono color={c.trufaDeep}>{caption.toUpperCase()}</Mono>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: c.ink }]}
          >
            {title}
          </Text>
          {!!subtitle && (
            <Text style={[styles.subtitle, { color: c.inkMuted }]}>
              {subtitle}
            </Text>
          )}
        </Animated.View>

        <Animated.View entering={enter(90)} style={styles.form}>
          {children}
        </Animated.View>

        {footer && (
          <Animated.View entering={enter(160)} style={styles.footer}>
            {footer}
          </Animated.View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

/** "Question? Link" line that closes the sign-in screens. */
export const AuthFooterLink = ({
  text,
  link,
  onPress,
}: {
  text: string;
  link: string;
  onPress: () => void;
}) => {
  const { c } = useAppTheme();
  return (
    <View style={styles.footerLine}>
      <Text style={[styles.footerText, { color: c.inkMuted }]}>{text}</Text>
      <Pressable accessibilityRole="link" hitSlop={12} onPress={onPress}>
        <Text style={[styles.footerLink, { color: c.ink }]}>{link}</Text>
      </Pressable>
    </View>
  );
};

/** Inline message under a form (error or success). */
export const FormNote = ({
  message,
  tone = "error",
}: {
  message: string;
  tone?: "error" | "success";
}) => {
  const { c } = useAppTheme();
  const color = tone === "error" ? c.lost : c.safe;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.note, { borderColor: color }]}
    >
      <MaterialCommunityIcons
        name={
          tone === "error" ? "alert-circle-outline" : "check-circle-outline"
        }
        size={18}
        color={color}
      />
      <Text style={[styles.noteText, { color: c.ink }]}>{message}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  field: { gap: 8 },
  fieldBox: {
    height: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  fieldInput: {
    flex: 1,
    height: "100%",
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
  },
  fieldError: { fontFamily: fonts.bodyMedium, fontSize: 13 },
  track: {
    width: 52,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    justifyContent: "center",
  },
  thumb: {
    width: 22,
    height: 22,
    borderRadius: 11,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  lang: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: 18,
    padding: 3,
    gap: 2,
  },
  langPill: {
    minWidth: 40,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  langText: { fontFamily: fonts.monoMedium, fontSize: 11, letterSpacing: 1 },
  screen: { flex: 1 },
  motif: { position: "absolute", top: -110, right: -130 },
  scroll: { flexGrow: 1, paddingHorizontal: 24 },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandDot: { width: 10, height: 10, borderRadius: 5 },
  brandText: { fontFamily: fonts.display, fontSize: 20 },
  heading: { marginTop: 56, gap: 10 },
  title: { fontFamily: fonts.display, fontSize: 38, lineHeight: 44 },
  subtitle: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  form: { marginTop: 32, gap: 18 },
  footer: { marginTop: 28, gap: 16 },
  footerLine: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  footerText: { fontFamily: fonts.body, fontSize: 15 },
  footerLink: {
    fontFamily: fonts.heading,
    fontSize: 15,
    textDecorationLine: "underline",
  },
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderLeftWidth: 3,
    paddingLeft: 12,
    paddingVertical: 4,
  },
  noteText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 14 },
});
