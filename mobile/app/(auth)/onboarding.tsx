import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
} from "react-native-reanimated";
import { fonts, springs, useAppTheme } from "../../src/theme";
import { Button, Mono, NosePrint } from "../../src/components/passport";
import { haptics } from "../../src/lib/haptics";
import { usePreferencesStore } from "../../src/store/preferences";

type Slide = {
  caption: string;
  lead: string;
  emphasis: string;
  subtitle: string;
  seed: number;
};

const SLIDES: Slide[] = [
  {
    caption: "Identidad",
    lead: "Identifica con la",
    emphasis: "huella nasal",
    subtitle:
      "La nariz de cada perro es única, como una huella digital. Usa Trufa ID para registrarla y proteger a tu mejor amigo.",
    seed: 11,
  },
  {
    caption: "Búsqueda",
    lead: "Encuentra perros",
    emphasis: "perdidos",
    subtitle:
      "Si encuentras un perro perdido, escanea su trufa y descubre al instante si está registrado en Trufa ID.",
    seed: 29,
  },
  {
    caption: "Comunidad",
    lead: "Una comunidad que",
    emphasis: "ayuda",
    subtitle:
      "Únete a miles de personas que reportan, comparten y reúnen perros con sus familias todos los días.",
    seed: 47,
  },
];

const Dash = ({ active }: { active: boolean }) => {
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => ({
    width: reduced
      ? active
        ? 32
        : 10
      : withSpring(active ? 32 : 10, springs.snappy),
  }));
  return (
    <Animated.View
      style={[
        styles.dash,
        { backgroundColor: active ? c.trufa : c.rule },
        style,
      ]}
    />
  );
};

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const setOnboardingDone = usePreferencesStore((s) => s.setOnboardingDone);
  const [step, setStep] = useState(0);
  const isLast = step === SLIDES.length - 1;
  const slide = SLIDES[step];

  const finish = () => {
    setOnboardingDone(true);
    router.replace("/(auth)/login");
  };

  const next = () => {
    if (isLast) finish();
    else setStep((s) => s + 1);
  };

  const go = (delta: number) => {
    const target = step + delta;
    if (target < 0 || target >= SLIDES.length) return;
    haptics.selection();
    setStep(target);
  };

  const swipe = Gesture.Pan()
    .activeOffsetX([-24, 24])
    .failOffsetY([-16, 16])
    .onEnd((e) => {
      if (e.translationX < -48) runOnJS(go)(1);
      else if (e.translationX > 48) runOnJS(go)(-1);
    });

  return (
    <GestureDetector gesture={swipe}>
      <View style={[styles.screen, { backgroundColor: c.paper }]}>
        <View
          style={[
            styles.panel,
            { backgroundColor: c.panel, paddingTop: insets.top + 12 },
          ]}
        >
          <View style={styles.topRow}>
            <View style={styles.brand}>
              <View style={[styles.brandDot, { backgroundColor: c.trufa }]} />
              <Text style={[styles.brandText, { color: c.onPanel }]}>
                Trufa ID
              </Text>
            </View>
            {!isLast && (
              <Pressable
                accessibilityRole="button"
                onPress={finish}
                hitSlop={14}
              >
                <Text style={[styles.skip, { color: c.onPanelMuted }]}>
                  Saltar
                </Text>
              </Pressable>
            )}
          </View>

          <View style={styles.printWrap}>
            <Animated.View
              key={`print-${step}`}
              entering={reduced ? undefined : FadeIn.duration(260)}
              exiting={reduced ? undefined : FadeOut.duration(160)}
            >
              <NosePrint
                seed={slide.seed}
                size={250}
                color={c.trufa}
                rings={9}
                strokeWidth={1.6}
                drawKey={step}
              />
            </Animated.View>
          </View>

          <Mono color={c.onPanelMuted}>
            {`0${step + 1} / 0${SLIDES.length} · ${slide.caption.toUpperCase()}`}
          </Mono>
        </View>

        <View style={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
          <Animated.View
            key={`text-${step}`}
            entering={
              reduced ? undefined : FadeInDown.springify().damping(18).delay(60)
            }
            style={styles.textWrap}
          >
            <Text
              accessibilityRole="header"
              style={[styles.title, { color: c.ink }]}
            >
              {slide.lead}{" "}
              <Text style={[styles.titleEm, { color: c.trufaDeep }]}>
                {slide.emphasis}
              </Text>
            </Text>
            <Text style={[styles.subtitle, { color: c.inkMuted }]}>
              {slide.subtitle}
            </Text>
          </Animated.View>

          <View style={styles.footer}>
            <View
              style={styles.dashes}
              accessible
              accessibilityLabel={`Paso ${step + 1} de ${SLIDES.length}`}
            >
              {SLIDES.map((s, i) => (
                <Dash key={s.caption} active={i === step} />
              ))}
            </View>
            <Button
              label={isLast ? "Comenzar" : "Continuar"}
              icon="arrow-right"
              onPress={next}
            />
          </View>
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  panel: {
    paddingHorizontal: 24,
    paddingBottom: 22,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    flex: 1.05,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 44,
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandDot: { width: 10, height: 10, borderRadius: 5 },
  brandText: { fontFamily: fonts.display, fontSize: 20 },
  skip: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  printWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  body: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 30,
    justifyContent: "space-between",
  },
  textWrap: { gap: 14 },
  title: { fontFamily: fonts.display, fontSize: 36, lineHeight: 42 },
  titleEm: { fontFamily: fonts.displayItalic },
  subtitle: { fontFamily: fonts.body, fontSize: 16, lineHeight: 24 },
  footer: { gap: 22 },
  dashes: { flexDirection: "row", gap: 6 },
  dash: { height: 4, borderRadius: 2 },
});
