import React, { useCallback, useMemo } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Line } from "react-native-svg";
import { fonts, springs, useAppTheme, type Palette } from "../../theme";
import { haptics } from "../../lib/haptics";
import { NosePrint, seedFromId } from "./NosePrint";
import { Stamp } from "./Stamp";

export type PassportDog = {
  id: string;
  name: string;
  breed?: string;
  photo?: string;
  lost: boolean;
  /** Short document code, e.g. "7F3A" */
  code: string;
  /** Registration year */
  since?: string;
  /** Third data field (age, size...) already formatted */
  detailLabel?: string;
  detailValue?: string;
};

export type PassportLabels = {
  document: string;
  lost: string;
  safe: string;
  id: string;
  since: string;
  open: (name: string, status: string) => string;
};

const CARD_HEIGHT = 348;
const SWIPE_THRESHOLD = 70;

const Field = ({ label, value, c }: { label: string; value: string; c: Palette }) => (
  <View style={styles.field}>
    <Text style={[styles.label, { color: c.inkFaint }]}>{label.toUpperCase()}</Text>
    <Text style={[styles.value, { color: c.ink }]} numberOfLines={1}>
      {value}
    </Text>
  </View>
);

/** One passport document. Purely presentational. */
export const PassportCard = ({
  dog,
  labels,
  animate,
}: {
  dog: PassportDog;
  labels: PassportLabels;
  animate: boolean;
}) => {
  const { c } = useAppTheme();
  const statusLabel = dog.lost ? labels.lost : labels.safe;
  const mrz = `TRF<${dog.name.toUpperCase().replace(/\s+/g, "<")}<<<<<<<<${dog.code}`;

  return (
    <View style={[styles.card, { backgroundColor: c.paperRaised, shadowColor: c.shadow }]}>
      <View style={styles.top}>
        {dog.photo ? (
          <Image source={{ uri: dog.photo }} style={styles.photo} />
        ) : (
          <View style={[styles.photo, styles.photoFallback, { backgroundColor: c.paperSunk }]}>
            <MaterialCommunityIcons name="dog" size={40} color={c.inkFaint} />
          </View>
        )}
        <View style={styles.identity}>
          <Text style={[styles.label, { color: c.inkFaint }]}>
            {labels.document.toUpperCase()}
          </Text>
          <Text
            style={[styles.name, { color: c.ink }]}
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {dog.name}
          </Text>
          {!!dog.breed && (
            <Text style={[styles.breed, { color: c.inkMuted }]} numberOfLines={1}>
              {dog.breed}
            </Text>
          )}
          <View style={styles.stampWrap}>
            <Stamp
              label={statusLabel}
              color={dog.lost ? c.lost : c.safe}
              landKey={animate ? dog.id : "static"}
            />
          </View>
        </View>
      </View>

      {/* Perforation with side notches, like a tear-off document */}
      <View style={styles.perforation}>
        <View style={[styles.notch, styles.notchLeft, { backgroundColor: c.paper }]} />
        <Svg height={2} width="100%">
          <Line
            x1="14"
            x2="100%"
            y1="1"
            y2="1"
            stroke={c.rule}
            strokeWidth={1.5}
            strokeDasharray={[5, 5]}
          />
        </Svg>
        <View style={[styles.notch, styles.notchRight, { backgroundColor: c.paper }]} />
      </View>

      <View style={styles.bottom}>
        <NosePrint
          seed={seedFromId(dog.id)}
          size={84}
          color={c.trufaDeep}
          draw={animate}
          drawKey={dog.id}
          delay={160}
        />
        <View style={styles.fields}>
          <Field label={labels.id} value={`TRF-${dog.code}`} c={c} />
          {!!dog.since && <Field label={labels.since} value={dog.since} c={c} />}
          {!!dog.detailLabel && !!dog.detailValue && (
            <Field label={dog.detailLabel} value={dog.detailValue} c={c} />
          )}
        </View>
      </View>

      <Text style={[styles.mrz, { color: c.inkFaint }]} numberOfLines={1}>
        {mrz}
      </Text>
    </View>
  );
};

type DeckProps = {
  dogs: PassportDog[];
  index: number;
  onIndexChange: (index: number) => void;
  onOpen: (dog: PassportDog) => void;
  labels: PassportLabels;
};

/**
 * Stack of passports. Drag sideways to bring the next dog forward, tap to open.
 * The card follows the finger with a slight tilt and rubber-bands back if released early.
 */
export const PassportDeck = ({ dogs, index, onIndexChange, onOpen, labels }: DeckProps) => {
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const pressed = useSharedValue(0);

  const count = dogs.length;
  const front = dogs[index] ?? dogs[0];
  const behind = count > 1 ? dogs[(index + 1) % count] : undefined;

  const advance = useCallback(() => {
    haptics.selection();
    onIndexChange((index + 1) % count);
  }, [index, count, onIndexChange]);

  const open = useCallback(() => {
    haptics.tap();
    onOpen(front);
  }, [front, onOpen]);

  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .enabled(count > 1)
      .activeOffsetX([-12, 12])
      .failOffsetY([-14, 14])
      .onChange((e) => {
        x.set(x.get() + e.changeX);
      })
      .onEnd((e) => {
        const flung = Math.abs(e.velocityX) > 900;
        if (Math.abs(x.get()) > SWIPE_THRESHOLD || flung) {
          const dir = x.get() < 0 ? -1 : 1;
          x.set(
            withTiming(dir * 420, { duration: reduced ? 0 : 180 }, (done) => {
              if (done) {
                runOnJS(advance)();
                x.set(0);
              }
            })
          );
        } else {
          x.set(withSpring(0, springs.snappy));
        }
      });

    const tap = Gesture.Tap()
      .maxDistance(10)
      .onBegin(() => {
        pressed.set(withTiming(1, { duration: 90 }));
      })
      .onFinalize(() => {
        pressed.set(withTiming(0, { duration: 160 }));
      })
      .onEnd((_e, success) => {
        if (success) runOnJS(open)();
      });

    return Gesture.Exclusive(pan, tap);
  }, [count, reduced, advance, open, x, pressed]);

  const frontStyle = useAnimatedStyle(() => ({
    opacity: interpolate(Math.abs(x.value), [0, 260, 420], [1, 1, 0]),
    transform: [
      { translateX: x.value },
      { rotate: `${interpolate(x.value, [-300, 300], [-9, 9])}deg` },
      { scale: 1 - 0.02 * pressed.value },
    ],
  }));

  // The card behind rises to the front as the top card leaves.
  const behindStyle = useAnimatedStyle(() => {
    const p = Math.min(1, Math.abs(x.value) / 220);
    return {
      opacity: 0.55 + 0.45 * p,
      transform: [
        { translateY: 12 * (1 - p) },
        { translateX: 10 * (1 - p) },
        { rotate: `${2.5 * (1 - p)}deg` },
        { scale: 0.96 + 0.04 * p },
      ],
    };
  });

  if (!front) return null;
  const status = front.lost ? labels.lost : labels.safe;

  return (
    <View>
      <View style={styles.deck}>
        {behind && (
          <Animated.View style={[StyleSheet.absoluteFill, behindStyle]} pointerEvents="none">
            <PassportCard dog={behind} labels={labels} animate={false} />
          </Animated.View>
        )}
        <GestureDetector gesture={gesture}>
          <Animated.View
            style={frontStyle}
            accessible
            accessibilityRole="button"
            accessibilityLabel={labels.open(front.name, status)}
            accessibilityActions={
              count > 1 ? [{ name: "increment" }, { name: "activate" }] : [{ name: "activate" }]
            }
            onAccessibilityAction={(e) => {
              if (e.nativeEvent.actionName === "increment") advance();
              else open();
            }}
          >
            <PassportCard dog={front} labels={labels} animate />
          </Animated.View>
        </GestureDetector>
      </View>

      {count > 1 && (
        <View style={styles.pager}>
          <Text style={[styles.pagerText, { color: c.ink }]}>
            {String(index + 1).padStart(2, "0")}
            <Text style={{ color: c.inkFaint }}> / {String(count).padStart(2, "0")}</Text>
          </Text>
          <View style={styles.ticks}>
            {dogs.map((d, i) => (
              <View
                key={d.id}
                style={[styles.tick, { backgroundColor: i === index ? c.ink : c.rule }]}
              />
            ))}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  deck: { height: CARD_HEIGHT },
  card: {
    height: CARD_HEIGHT,
    borderRadius: 28,
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 6,
  },
  top: { flexDirection: "row", gap: 16, padding: 22, paddingBottom: 20 },
  photo: { width: 124, height: 148, borderRadius: 20 },
  photoFallback: { alignItems: "center", justifyContent: "center" },
  identity: { flex: 1, minWidth: 0, paddingTop: 4 },
  label: { fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4 },
  name: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36, marginTop: 4 },
  breed: { fontFamily: fonts.bodyMedium, fontSize: 13, marginTop: 2 },
  stampWrap: { marginTop: 18 },
  perforation: { height: 16, justifyContent: "center" },
  notch: { position: "absolute", width: 16, height: 16, borderRadius: 8, top: 0 },
  notchLeft: { left: -8 },
  notchRight: { right: -8 },
  bottom: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 16,
    paddingHorizontal: 22,
    paddingTop: 12,
  },
  fields: { flex: 1, flexDirection: "row", flexWrap: "wrap", rowGap: 10, paddingBottom: 4 },
  field: { width: "50%" },
  value: { fontFamily: fonts.monoMedium, fontSize: 13, marginTop: 2 },
  mrz: {
    fontFamily: fonts.mono,
    fontSize: 10,
    letterSpacing: 1.6,
    paddingHorizontal: 22,
    paddingTop: 14,
  },
  pager: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 22,
    paddingHorizontal: 2,
  },
  pagerText: { fontFamily: fonts.monoMedium, fontSize: 11, letterSpacing: 1 },
  ticks: { flexDirection: "row", gap: 6 },
  tick: { width: 22, height: 2, borderRadius: 2 },
});
