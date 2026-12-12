import React, { useState } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Image,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Text,
} from "react-native";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import Animated, {
  FadeInRight,
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
} from "react-native-reanimated";
import {
  Button,
  Field,
  FormScaffold,
  Mono,
  PhotoSlot,
  TopBar,
} from "../src/components/passport";
import type { IconName } from "../src/components/passport";
import { CameraGuideOverlay } from "../src/components/CameraGuideOverlay";
import { InfoTip } from "../src/components/InfoTip";
import {
  LocationPickerField,
  LocationValue,
} from "../src/components/LocationPickerField";
import { LocationSearchField } from "../src/components/LocationSearchField";
import { fonts, springs, useAppTheme } from "../src/theme";
import { sightingsApi } from "../src/api/sightings";
import { uploadDogPhoto } from "../src/lib/supabase";
import { useAuthStore } from "../src/store/auth";
import { queryKeys } from "../src/lib/queryClient";
import { useQueryClient } from "@tanstack/react-query";

const STEPS = ["Foto", "Trufa", "Ubicación", "Publicar"];
const TOTAL = STEPS.length;

/** Progress segment: filled up to the current step, the current one is wider. */
const StepBar = ({
  filled,
  active,
  onInk,
}: {
  filled: boolean;
  active: boolean;
  onInk: boolean;
}) => {
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => ({
    flex: reduced
      ? active
        ? 3
        : 1
      : withSpring(active ? 3 : 1, springs.snappy),
  }));
  return (
    <Animated.View
      style={[
        styles.stepBar,
        { backgroundColor: filled ? c.trufa : onInk ? c.panelRule : c.rule },
        style,
      ]}
    />
  );
};

export default function FoundDogScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);

  const [step, setStep] = useState(1);
  const [photo, setPhoto] = useState<string | null>(null);
  const [noseScanned, setNoseScanned] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [location, setLocation] = useState<LocationValue | undefined>(
    undefined,
  );
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      allowsEditing: true,
    });
    if (!result.canceled) setPhoto(result.assets[0].uri);
  };

  const simulateScan = () => {
    setScanning(true);
    setTimeout(() => {
      setScanning(false);
      setNoseScanned(true);
    }, 1500);
  };

  const canContinue = (() => {
    if (step === 1) return !!photo;
    if (step === 2) return true; // Step 2 is skippable
    if (step === 3) return !!location;
    if (step === 4) return true;
    return false;
  })();

  const goNext = async () => {
    if (step < TOTAL) {
      setStep((s) => s + 1);
      return;
    }
    setSubmitting(true);
    try {
      let imageUrl: string | undefined;
      if (photo && user?.id) {
        try {
          imageUrl = await uploadDogPhoto(photo, user.id);
        } catch {
          // Continue without photo if upload fails
        }
      }

      await sightingsApi.create({
        latitude: location?.latitude ?? 0,
        longitude: location?.longitude ?? 0,
        addressText: location?.address,
        imageUrl,
        notes: comment || undefined,
      });

      qc.invalidateQueries({ queryKey: queryKeys.sightingsPublic });
      qc.invalidateQueries({ queryKey: queryKeys.lostReportsPublic });

      Alert.alert(
        "Reporte publicado",
        "Tu hallazgo ya está visible para la comunidad.",
      );
      router.replace("/(tabs)/feed");
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "No pudimos crear el reporte");
    } finally {
      setSubmitting(false);
    }
  };

  const goBack = () => {
    if (step > 1) setStep((s) => s - 1);
    else router.back();
  };

  const { c } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const entering = reduced ? undefined : FadeInRight.springify().damping(20);
  const onInk = step === 2;

  const progress = (
    <View
      style={styles.progress}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Paso ${step} de ${TOTAL}: ${STEPS[step - 1]}`}
    >
      <View style={styles.stepBars}>
        {STEPS.map((label, i) => (
          <StepBar
            key={label}
            filled={i < step}
            active={i === step - 1}
            onInk={onInk}
          />
        ))}
      </View>
      <Mono color={onInk ? c.onPanelMuted : c.inkMuted}>
        {`PASO ${step} DE ${TOTAL} · ${STEPS[step - 1].toUpperCase()}`}
      </Mono>
    </View>
  );

  const footer = (
    <>
      {step > 1 && (
        <Button
          label="Atrás"
          variant={onInk ? "onInk" : "outline"}
          onPress={goBack}
        />
      )}
      <Button
        label={
          submitting
            ? "Procesando..."
            : step === TOTAL
              ? noseScanned
                ? "Buscar coincidencia"
                : "Publicar como encontrado"
              : "Continuar"
        }
        icon={
          submitting
            ? undefined
            : step === TOTAL
              ? noseScanned
                ? "magnify"
                : "send"
              : "arrow-right"
        }
        variant={onInk || step === TOTAL ? "accent" : "action"}
        onPress={goNext}
        loading={submitting}
        disabled={!canContinue || submitting}
        style={styles.flex}
      />
    </>
  );

  // The capture step sits on ink, like the scanner screens.
  if (step === 2) {
    return (
      <KeyboardAvoidingView
        style={[styles.flex, { backgroundColor: c.panel }]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <StatusBar style="light" />
        <TopBar title="Encontré un perro" onBack={goBack} color={c.onPanel} />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.inkScroll}
        >
          {progress}
          <Text
            accessibilityRole="header"
            style={[styles.inkTitle, { color: c.onPanel }]}
          >
            Escanea su <Text style={styles.inkTitleItalic}>trufa</Text>
          </Text>
          <Text style={[styles.inkSub, { color: c.onPanelMuted }]}>
            Si el perro está calmado, escanear su nariz aumenta la precisión
          </Text>

          <Animated.View key="step-2" entering={entering} style={styles.step}>
            <View
              style={[
                styles.stage,
                {
                  backgroundColor: c.panelRaised,
                  borderColor: c.panelRule,
                },
              ]}
            >
              <CameraGuideOverlay size={180} color={c.trufa} />
              {scanning && (
                <View style={styles.stageOverlay}>
                  <View style={styles.stageDim} />
                  <ActivityIndicator color={c.trufa} size="large" />
                </View>
              )}
              {noseScanned && !scanning && (
                <View style={styles.stageOverlay}>
                  <View
                    style={[styles.stageCheck, { backgroundColor: c.safe }]}
                  >
                    <MaterialCommunityIcons
                      name="check"
                      size={36}
                      color="#FFFFFF"
                    />
                  </View>
                </View>
              )}
            </View>

            <Mono color={c.onPanelMuted} style={styles.stageCaption}>
              {noseScanned
                ? "ESCANEO COMPLETO"
                : "CENTRA LA NARIZ EN EL CÍRCULO"}
            </Mono>

            <Button
              label={
                noseScanned
                  ? "Trufa escaneada"
                  : scanning
                    ? "Escaneando..."
                    : "Escanear trufa"
              }
              icon={noseScanned ? "check-circle" : "line-scan"}
              variant={noseScanned ? "safe" : "accent"}
              onPress={simulateScan}
              loading={scanning}
              disabled={scanning || noseScanned}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Omitir este paso"
              onPress={() => setStep(3)}
              style={({ pressed }) => [
                styles.skip,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <Text style={[styles.skipText, { color: c.onPanelMuted }]}>
                Omitir este paso
              </Text>
            </Pressable>
          </Animated.View>
        </ScrollView>
        <View
          style={[
            styles.inkFooter,
            {
              borderColor: c.panelRule,
              backgroundColor: c.panel,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          {footer}
        </View>
      </KeyboardAvoidingView>
    );
  }

  return (
    <FormScaffold
      caption="Encontré un perro"
      title={
        step === 1
          ? "Sube una foto"
          : step === 3
            ? "¿Dónde lo encontraste?"
            : "Listo para publicar"
      }
      subtitle={
        step === 1
          ? "Una foto clara ayuda a identificar al perro más rápido"
          : step === 3
            ? "Esta información ayuda a notificar a la familia más cercana"
            : "Revisa los datos y publica para activar la búsqueda"
      }
      onBack={goBack}
      top={progress}
      footer={footer}
    >
      {step === 1 && (
        <Animated.View key="step-1" entering={entering} style={styles.step}>
          <View style={styles.photoBlock}>
            <PhotoSlot
              uri={photo ?? undefined}
              onPress={pickPhoto}
              hint="Toca para subir"
            />
            <Mono color={c.inkFaint}>JPG, PNG HASTA 5MB</Mono>
          </View>

          <InfoTip
            tone="orange"
            emoji="📸"
            title="Tips para una buena foto"
            body="Captura al perro de cuerpo completo, con buena luz y un ángulo claro de su cara."
          />
        </Animated.View>
      )}

      {step === 3 && (
        <Animated.View key="step-3" entering={entering} style={styles.step}>
          <LocationPickerField
            label="Seleccionar en el mapa"
            placeholder="Toca para abrir el mapa"
            value={location}
            onChange={setLocation}
          />

          <View style={styles.orDivider}>
            <View style={[styles.orLine, { backgroundColor: c.rule }]} />
            <Mono color={c.inkFaint}>O</Mono>
            <View style={[styles.orLine, { backgroundColor: c.rule }]} />
          </View>

          <LocationSearchField
            label="Buscar dirección"
            value={
              location
                ? {
                    name:
                      location.address ??
                      `${location.latitude.toFixed(4)}, ${location.longitude.toFixed(4)}`,
                    latitude: location.latitude,
                    longitude: location.longitude,
                  }
                : null
            }
            onChange={(loc) => {
              if (loc) {
                setLocation({
                  latitude: loc.latitude,
                  longitude: loc.longitude,
                  address: loc.name,
                });
              } else {
                setLocation(undefined);
              }
            }}
            placeholder="Ej: Parque Forestal, Santiago"
          />

          <Field
            label="Comentario (opcional)"
            placeholder="Estado del perro, comportamiento, dónde lo dejarás, etc."
            multiline
            numberOfLines={4}
            autoCapitalize="sentences"
            value={comment}
            onChangeText={setComment}
          />
        </Animated.View>
      )}

      {step === 4 && (
        <Animated.View key="step-4" entering={entering} style={styles.step}>
          <View style={styles.summary}>
            {photo && (
              <Image
                source={{ uri: photo }}
                accessibilityIgnoresInvertColors
                style={[
                  styles.summaryPhoto,
                  { backgroundColor: c.paperSunk, borderColor: c.rule },
                ]}
              />
            )}
            <View style={[styles.summaryRows, { borderColor: c.rule }]}>
              <SummaryItem icon="image" label="Foto" ok={!!photo} />
              <SummaryItem
                icon="line-scan"
                label="Trufa escaneada"
                ok={noseScanned}
              />
              <SummaryItem
                icon="map-marker"
                label="Ubicación"
                ok={!!location}
              />
            </View>
          </View>

          {submitting && (
            <View style={styles.searching} accessibilityLiveRegion="polite">
              <ActivityIndicator color={c.trufa} />
              <Mono color={c.trufaDeep}>BUSCANDO COINCIDENCIAS...</Mono>
            </View>
          )}

          <InfoTip
            tone="purple"
            emoji="✨"
            title="¿Qué pasará?"
            body={
              noseScanned
                ? "Compararemos la trufa con todos los perros registrados. Si hay coincidencia, te avisaremos al instante."
                : "Tu reporte aparecerá en la comunidad y notificaremos a usuarios cercanos."
            }
          />
        </Animated.View>
      )}
    </FormScaffold>
  );
}

/** One line of the review: icon, label and whether it was provided. */
function SummaryItem({
  icon,
  label,
  ok,
}: {
  icon: IconName;
  label: string;
  ok: boolean;
}) {
  const { c } = useAppTheme();
  return (
    <View
      style={[styles.summaryRow, { borderColor: c.rule }]}
      accessible
      accessibilityLabel={`${label}: ${ok ? "sí" : "no"}`}
    >
      <MaterialCommunityIcons
        name={icon}
        size={20}
        color={ok ? c.ink : c.inkFaint}
      />
      <Text style={[styles.summaryLabel, { color: ok ? c.ink : c.inkMuted }]}>
        {label}
      </Text>
      <MaterialCommunityIcons
        name={ok ? "check" : "minus"}
        size={18}
        color={ok ? c.safe : c.inkFaint}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  progress: { gap: 10, marginBottom: 22 },
  stepBars: { flexDirection: "row", gap: 6 },
  stepBar: { height: 4, borderRadius: 2 },
  step: { gap: 20 },

  // Ink (capture) step
  inkScroll: { paddingHorizontal: 24, paddingTop: 8, paddingBottom: 32 },
  inkTitle: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40 },
  inkTitleItalic: { fontFamily: fonts.displayItalic },
  inkSub: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
    marginBottom: 28,
  },
  stage: {
    height: 280,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  stageOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  stageDim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#000000",
    opacity: 0.5,
  },
  stageCheck: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  stageCaption: { textAlign: "center", lineHeight: 16 },
  skip: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  skipText: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 15,
    textDecorationLine: "underline",
  },
  inkFooter: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 24,
    paddingTop: 14,
    borderTopWidth: 1,
  },

  // Paper steps
  photoBlock: { alignItems: "center", gap: 6 },
  orDivider: { flexDirection: "row", alignItems: "center", gap: 14 },
  orLine: { flex: 1, height: 1 },
  summary: { flexDirection: "row", alignItems: "flex-start", gap: 16 },
  summaryPhoto: { width: 96, height: 116, borderRadius: 18, borderWidth: 1 },
  summaryRows: { flex: 1, borderTopWidth: 1 },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    borderBottomWidth: 1,
  },
  summaryLabel: { flex: 1, fontFamily: fonts.bodyMedium, fontSize: 15 },
  searching: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingVertical: 4,
  },
});
