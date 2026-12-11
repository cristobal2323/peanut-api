import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Svg, { Circle, Path } from "react-native-svg";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { fonts, useAppTheme } from "../../src/theme";
import { haptics } from "../../src/lib/haptics";
import { biometricsApi } from "../../src/api/biometrics";
import { uploadDogPhoto } from "../../src/lib/supabase";
import { useAuthStore } from "../../src/store/auth";
import {
  Button,
  CircleButton,
  Mono,
  NosePrint,
} from "../../src/components/passport";

const INK = "#17120E";
const ON_INK = "#F3EEE4";
const ON_INK_MUTED = "#9C9285";
const RETICLE = 264;

/** Framing guide: dashed ring with corner ticks that breathes while aiming. */
const Reticle = ({ color, animate }: { color: string; animate: boolean }) => {
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (!animate) return;
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    );
    return () => cancelAnimation(pulse);
  }, [animate, pulse]);

  const style = useAnimatedStyle(() => ({
    opacity: 0.75 + 0.25 * pulse.value,
    transform: [{ scale: 1 + 0.03 * pulse.value }],
  }));

  return (
    <Animated.View style={style}>
      <Svg width={RETICLE} height={RETICLE} viewBox="0 0 264 264">
        <Circle
          cx={132}
          cy={132}
          r={118}
          stroke={color}
          strokeWidth={1.5}
          strokeDasharray={[3, 8]}
          fill="none"
        />
        <Circle
          cx={132}
          cy={132}
          r={84}
          stroke="rgba(243,238,228,0.35)"
          strokeWidth={1}
          fill="none"
        />
        <Path
          d="M8 44V20a12 12 0 0 1 12-12h24M220 8h24a12 12 0 0 1 12 12v24M256 220v24a12 12 0 0 1-12 12h-24M44 256H20a12 12 0 0 1-12-12v-24"
          stroke={color}
          strokeWidth={3}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
    </Animated.View>
  );
};

type Phase = "permission" | "framing" | "captured" | "saving";

export default function ScanNoseScreen() {
  const router = useRouter();
  const { dogId, fromRegister, fromIdentify } = useLocalSearchParams<{
    dogId?: string;
    fromRegister?: string;
    fromIdentify?: string;
  }>();
  const insets = useSafeAreaInsets();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const cameraRef = useRef<CameraView | null>(null);

  const [permission, requestPermission] = useCameraPermissions();
  const [phase, setPhase] = useState<Phase>("framing");
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [quality, setQuality] = useState<"good" | "poor" | null>(null);
  const userId = useAuthStore((state) => state.user?.id);

  const requestCameraPerm = async () => {
    const res = await requestPermission();
    if (!res.granted) {
      Alert.alert(
        "Cámara denegada",
        "Necesitamos acceso a la cámara para escanear la trufa.",
      );
    }
  };

  const onCapture = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.8,
      });
      if (!photo) return;
      setCapturedUri(photo.uri);
      setQuality("good");
      setPhase("captured");
      haptics.success();
    } catch (e) {
      Alert.alert("Error", "No pudimos capturar la imagen.");
    }
  };

  const retake = () => {
    setCapturedUri(null);
    setQuality(null);
    setPhase("framing");
  };

  const confirm = async () => {
    if (!capturedUri || !userId) return;
    setPhase("saving");
    try {
      const imageUrl = await uploadDogPhoto(capturedUri, userId);
      if (fromIdentify === "true") {
        const scan = await biometricsApi.scanNose(imageUrl);
        if (scan.status === "MATCHED") {
          router.replace({
            pathname: "/scan/match/[id]",
            params: { id: scan.id },
          });
        } else {
          router.replace("/scan/match/no-match");
        }
      } else if (dogId) {
        await biometricsApi.enrollNosePrint(dogId, imageUrl);
        router.replace({
          pathname: "/scan/confirmation",
          params: { dogId },
        });
      } else {
        router.back();
      }
    } catch (e) {
      setPhase("captured");
      Alert.alert(
        "Error",
        e instanceof Error && e.message
          ? e.message
          : "No pudimos procesar la trufa. Intenta nuevamente.",
      );
    }
  };

  // While the print is being analysed the rings redraw in a loop.
  const [drawTick, setDrawTick] = useState(0);
  useEffect(() => {
    if (phase !== "saving" || reduced) return;
    const timer = setInterval(() => setDrawTick((n) => n + 1), 1500);
    return () => clearInterval(timer);
  }, [phase, reduced]);

  if (!permission) {
    return (
      <View style={[styles.permWrap, { backgroundColor: c.paper }]}>
        <ActivityIndicator color={c.trufa} />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.permWrap, { backgroundColor: c.paper }]}>
        <View style={[styles.permBack, { top: insets.top + 8 }]}>
          <CircleButton
            icon="arrow-left"
            label="Volver"
            tone="line"
            onPress={() => router.back()}
          />
        </View>
        <MaterialCommunityIcons
          name="camera-outline"
          size={44}
          color={c.trufaDeep}
        />
        <Text style={[styles.permTitle, { color: c.ink }]}>
          Permiso de cámara
        </Text>
        <Text style={[styles.permBody, { color: c.inkMuted }]}>
          Necesitamos acceso a tu cámara para capturar la trufa de tu perro.
        </Text>
        <Button
          label="Permitir cámara"
          icon="camera-outline"
          onPress={requestCameraPerm}
          style={styles.permBtn}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Camera or captured photo */}
      {phase === "framing" && (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          autofocus="on"
        />
      )}
      {(phase === "captured" || phase === "saving") && capturedUri && (
        <Image source={{ uri: capturedUri }} style={StyleSheet.absoluteFill} />
      )}
      {phase === "saving" && (
        <View style={[StyleSheet.absoluteFill, styles.dim]} />
      )}

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <CircleButton
          icon="close"
          label="Cerrar"
          tone="glass"
          onPress={() => router.back()}
          disabled={phase === "saving"}
        />
        <View style={styles.headerPill}>
          <View style={[styles.headerDot, { backgroundColor: c.trufa }]} />
          <Mono color={ON_INK}>ESCANEAR TRUFA</Mono>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      {/* Guide / analysis */}
      <View style={styles.center} pointerEvents="none">
        {phase === "framing" && <Reticle color={c.trufa} animate={!reduced} />}
        {phase === "saving" && (
          <>
            <NosePrint
              seed={7}
              rings={9}
              size={200}
              color={c.trufa}
              drawKey={drawTick}
            />
            <Mono color={ON_INK} style={styles.analysing}>
              ANALIZANDO TRUFA
            </Mono>
          </>
        )}
      </View>

      {/* Bottom panel */}
      <View style={[styles.bottomPanel, { paddingBottom: insets.bottom + 20 }]}>
        {phase === "framing" && (
          <>
            <Mono color={ON_INK_MUTED} style={styles.instructions}>
              CENTRA LA NARIZ EN EL CÍRCULO Y MANTÉN LA CÁMARA ESTABLE
            </Mono>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Capturar"
              onPress={onCapture}
              style={({ pressed }) => [
                styles.shutter,
                {
                  borderColor: c.trufa,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                },
              ]}
            >
              <View style={styles.shutterInner} />
            </Pressable>
          </>
        )}

        {phase === "captured" && (
          <>
            {quality === "good" && (
              <View style={styles.quality}>
                <MaterialCommunityIcons
                  name="check-circle"
                  size={18}
                  color="#5DB58C"
                />
                <Mono color={ON_INK}>EXCELENTE CAPTURA</Mono>
              </View>
            )}
            <View style={styles.confirmRow}>
              <Button
                label="Tomar otra"
                icon="camera-retake-outline"
                variant="onInk"
                onPress={retake}
                style={styles.flex}
              />
              <Button
                label="Confirmar"
                icon="check"
                variant="accent"
                onPress={confirm}
                style={styles.flex}
              />
            </View>
          </>
        )}

        {phase === "saving" && (
          <Mono color={ON_INK_MUTED} style={styles.instructions}>
            GUARDANDO…
          </Mono>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#000000" },
  flex: { flex: 1 },
  permWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  permBack: { position: "absolute", left: 20 },
  permTitle: {
    fontFamily: fonts.displayMedium,
    fontSize: 30,
    lineHeight: 34,
    marginTop: 16,
  },
  permBody: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
    marginTop: 8,
  },
  permBtn: { alignSelf: "stretch", marginTop: 24 },
  dim: { backgroundColor: "rgba(23,18,14,0.72)" },
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerPill: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: "rgba(23,18,14,0.55)",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerDot: { width: 7, height: 7, borderRadius: 4 },
  headerSpacer: { width: 44 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  analysing: { marginTop: 18, letterSpacing: 2 },
  bottomPanel: {
    backgroundColor: INK,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 22,
    alignItems: "center",
    minHeight: 150,
  },
  instructions: { textAlign: "center", lineHeight: 16 },
  shutter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: ON_INK,
  },
  quality: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  confirmRow: { flexDirection: "row", gap: 12, alignSelf: "stretch" },
});
