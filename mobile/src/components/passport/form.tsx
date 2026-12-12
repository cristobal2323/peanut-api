import React, { useState } from "react";
import {
  Image,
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
import { CircleButton, Mono, TopBar, type IconName } from "./ui";

type FieldProps = Omit<TextInputProps, "style"> & {
  label: string;
  error?: string;
  /** Hides the text and adds a show/hide control. */
  secure?: boolean;
  icon?: IconName;
  /** Marks the caption with an asterisk. */
  required?: boolean;
};

/** Mono caption above a control, with the required mark. */
export const FieldLabel = ({
  label,
  required,
  color,
}: {
  label: string;
  required?: boolean;
  color?: string;
}) => {
  const { c } = useAppTheme();
  return (
    <Mono color={color ?? c.inkMuted}>
      {label.toUpperCase()}
      {required && <Text style={{ color: c.lost }}> *</Text>}
    </Mono>
  );
};

/** Text field: mono caption, paper box, ink border on focus, red on error. */
export const Field = ({
  label,
  error,
  secure,
  icon,
  required,
  onFocus,
  onBlur,
  ...rest
}: FieldProps) => {
  const multiline = !!rest.multiline;
  const { c } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);
  const border = error ? c.lost : focused ? c.ink : c.rule;

  return (
    <View style={styles.field}>
      <FieldLabel
        label={label}
        required={required}
        color={error ? c.lost : undefined}
      />
      <View
        style={[
          styles.fieldBox,
          multiline && styles.fieldBoxMulti,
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
          textAlignVertical={multiline ? "top" : "center"}
          style={[
            styles.fieldInput,
            multiline && styles.fieldInputMulti,
            { color: c.ink },
          ]}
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

/** One-of-N choice laid out as equal pills. */
export function Segmented<T extends string>({
  label,
  required,
  value,
  options,
  onChange,
}: {
  label: string;
  required?: boolean;
  value: T;
  options: { label: string; value: T; icon?: IconName }[];
  onChange: (next: T) => void;
}) {
  const { c } = useAppTheme();
  return (
    <View style={styles.field} accessibilityRole="radiogroup">
      <FieldLabel label={label} required={required} />
      <View style={styles.segRow}>
        {options.map((opt) => {
          const active = opt.value === value;
          const fg = active ? c.onAction : c.ink;
          return (
            <Pressable
              key={opt.value}
              accessibilityRole="radio"
              accessibilityLabel={opt.label}
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (active) return;
                haptics.selection();
                onChange(opt.value);
              }}
              style={[
                styles.seg,
                {
                  backgroundColor: active ? c.action : c.paperRaised,
                  borderColor: active ? c.action : c.rule,
                },
              ]}
            >
              {opt.icon && (
                <MaterialCommunityIcons name={opt.icon} size={18} color={fg} />
              )}
              <Text style={[styles.segText, { color: fg }]}>{opt.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Checkbox with its label; the whole row is the target. */
export const Check = ({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) => {
  const { c } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      onPress={() => {
        haptics.selection();
        onChange(!checked);
      }}
      style={styles.check}
    >
      <View
        style={[
          styles.checkBox,
          {
            borderColor: checked ? c.action : c.inkFaint,
            backgroundColor: checked ? c.action : "transparent",
          },
        ]}
      >
        {checked && (
          <MaterialCommunityIcons name="check" size={16} color={c.onAction} />
        )}
      </View>
      <Text style={[styles.checkText, { color: c.ink }]}>{label}</Text>
    </Pressable>
  );
};

/** Photo slot: passport-style portrait for dogs, circle for people. */
export const PhotoSlot = ({
  uri,
  onPress,
  hint,
  shape = "portrait",
}: {
  uri?: string;
  onPress: () => void;
  hint: string;
  shape?: "portrait" | "circle";
}) => {
  const { c } = useAppTheme();
  const size =
    shape === "circle"
      ? { width: 116, height: 116, borderRadius: 58 }
      : { width: 132, height: 160, borderRadius: 24 };
  return (
    <View style={styles.photoWrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hint}
        onPress={() => {
          haptics.tap();
          onPress();
        }}
        style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
      >
        <View
          style={[
            styles.photo,
            size,
            { backgroundColor: c.paperSunk, borderColor: c.rule },
          ]}
        >
          {uri ? (
            <Image source={{ uri }} style={styles.photoImg} />
          ) : (
            <View style={styles.photoEmpty}>
              <NosePrint
                seed={5}
                size={84}
                color={c.inkFaint}
                rings={6}
                draw={false}
              />
            </View>
          )}
        </View>
        <View
          style={[
            styles.photoBadge,
            { backgroundColor: c.trufa, borderColor: c.paper },
          ]}
        >
          <MaterialCommunityIcons
            name={uri ? "pencil" : "camera-plus-outline"}
            size={18}
            color={c.onTrufa}
          />
        </View>
      </Pressable>
      <Mono color={c.inkMuted}>{hint.toUpperCase()}</Mono>
    </View>
  );
};

/**
 * Frame for editing screens: top bar, serif title, scrolling body and a
 * footer of actions that stays above the keyboard.
 */
export const FormScaffold = ({
  caption,
  title,
  subtitle,
  onBack,
  children,
  footer,
  top,
  modal,
  backIcon,
}: {
  modal?: boolean;
  backIcon?: IconName;
  /** Mono text in the top bar. */
  caption?: string;
  title: string;
  subtitle?: string;
  onBack: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Sits between the top bar and the title (progress, etc.). */
  top?: React.ReactNode;
}) => {
  const { c } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={[styles.screen, { backgroundColor: c.paper }]}
    >
      <TopBar
        title={caption}
        onBack={onBack}
        modal={modal}
        backIcon={backIcon}
      />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.formScroll}
      >
        {top}
        <Text
          accessibilityRole="header"
          style={[styles.formTitle, { color: c.ink }]}
        >
          {title}
        </Text>
        {!!subtitle && (
          <Text style={[styles.formSub, { color: c.inkMuted }]}>
            {subtitle}
          </Text>
        )}
        <View style={styles.formBody}>{children}</View>
      </ScrollView>
      {footer && (
        <View
          style={[
            styles.formFooter,
            {
              borderColor: c.rule,
              backgroundColor: c.paper,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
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
  fieldBoxMulti: {
    height: undefined,
    minHeight: 120,
    alignItems: "flex-start",
    paddingVertical: 12,
  },
  fieldInputMulti: { height: undefined, minHeight: 92 },
  segRow: { flexDirection: "row", gap: 8 },
  seg: {
    flex: 1,
    height: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  segText: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  check: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 44,
  },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  checkText: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15 },
  photoWrap: { alignItems: "center", gap: 10 },
  photo: { overflow: "hidden", borderWidth: 1.5 },
  photoImg: { width: "100%", height: "100%" },
  photoEmpty: { flex: 1, alignItems: "center", justifyContent: "center" },
  photoBadge: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  formScroll: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 32 },
  formTitle: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40 },
  formSub: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
  },
  formBody: { marginTop: 28, gap: 20 },
  formFooter: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 24,
    paddingTop: 14,
    borderTopWidth: 1,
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
