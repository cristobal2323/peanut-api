import React, { useState } from "react";
import { View, StyleSheet, Pressable, Alert, Text } from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import * as Location from "expo-location";
import * as ImagePicker from "expo-image-picker";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import {
  Button,
  Field,
  FieldLabel,
  FormNote,
  FormScaffold,
  Mono,
  PhotoSlot,
} from "../src/components/passport";
import {
  LocationPickerField,
  LocationValue,
} from "../src/components/LocationPickerField";
import { LocationSearchField } from "../src/components/LocationSearchField";
import { fonts, useAppTheme } from "../src/theme";
import { sightingsApi } from "../src/api/sightings";
import { uploadDogPhoto } from "../src/lib/supabase";
import { useAuthStore } from "../src/store/auth";
import { queryKeys } from "../src/lib/queryClient";

export default function ReportSightingScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const user = useAuthStore((s) => s.user);
  const { reportId } = useLocalSearchParams<{ reportId?: string }>();

  const [location, setLocation] = useState<LocationValue | undefined>();
  const [comment, setComment] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);

  const useCurrentLocation = async () => {
    setDetectingLocation(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permiso denegado",
          "Activa la ubicación en los ajustes del dispositivo.",
        );
        return;
      }
      const loc = await Location.getCurrentPositionAsync({});
      const [geo] = await Location.reverseGeocodeAsync({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      }).catch(() => [null]);

      const address = geo
        ? [geo.street, geo.city, geo.region].filter(Boolean).join(", ")
        : undefined;

      setLocation({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        address,
      });
    } catch {
      Alert.alert("Error", "No se pudo obtener la ubicación.");
    } finally {
      setDetectingLocation(false);
    }
  };

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (!result.canceled) setPhoto(result.assets[0].uri);
  };

  const submit = async () => {
    setError(null);
    if (!photo) {
      setError("Sube una foto del perro que viste");
      return;
    }
    if (comment.trim().length < 4) {
      setError("Comparte más detalles sobre el avistamiento");
      return;
    }
    if (!location) {
      setError("Selecciona dónde viste al perro");
      return;
    }

    setSubmitting(true);
    try {
      let imageUrl: string | undefined;
      if (photo && user?.id) {
        try {
          imageUrl = await uploadDogPhoto(photo, user.id);
        } catch {}
      }

      await sightingsApi.create({
        latitude: location.latitude,
        longitude: location.longitude,
        addressText: location.address,
        imageUrl,
        notes: comment,
        lostReportId: reportId || undefined,
      });

      qc.invalidateQueries({ queryKey: queryKeys.sightingsPublic });
      if (reportId) {
        qc.invalidateQueries({ queryKey: queryKeys.lostReport(reportId) });
      }

      Alert.alert("Avistamiento enviado", "Gracias por ayudar a la comunidad.");
      router.back();
    } catch {
      setError("No pudimos enviar el reporte");
    } finally {
      setSubmitting(false);
    }
  };

  const enter = (delay: number) =>
    reduced ? undefined : FadeInDown.delay(delay).springify().damping(18);

  const orDivider = (
    <View style={styles.orDivider}>
      <View style={[styles.orLine, { backgroundColor: c.rule }]} />
      <Mono color={c.inkFaint}>O</Mono>
      <View style={[styles.orLine, { backgroundColor: c.rule }]} />
    </View>
  );

  return (
    <FormScaffold
      modal
      backIcon="close"
      caption="Ayuda a una familia"
      title="Reportar avistamiento"
      subtitle="Tu reporte aparecerá en la búsqueda y notificará al dueño en tiempo real."
      onBack={() => {
        if (router.canGoBack()) router.back();
      }}
      footer={
        <Button
          label={submitting ? "Enviando..." : "Enviar reporte"}
          icon="send"
          onPress={submit}
          loading={submitting}
          style={styles.footerButton}
        />
      }
    >
      <Animated.View entering={enter(0)} style={styles.group}>
        <PhotoSlot
          uri={photo ?? undefined}
          onPress={pickPhoto}
          hint="Subir foto *"
        />

        <Field
          label="¿Qué viste?"
          required
          placeholder="Ej. Lo vi cerca del parque, parecía perdido y asustado..."
          multiline
          numberOfLines={5}
          autoCapitalize="sentences"
          value={comment}
          onChangeText={setComment}
        />
      </Animated.View>

      {/* Location section */}
      <Animated.View entering={enter(80)} style={styles.group}>
        <View style={styles.locHead}>
          <FieldLabel label="¿Dónde lo viste?" required />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Usar mi ubicación actual"
            accessibilityState={{
              disabled: detectingLocation,
              busy: detectingLocation,
            }}
            style={({ pressed }) => [
              styles.currentLocBtn,
              {
                backgroundColor: c.paperRaised,
                borderColor: location ? c.safe : c.rule,
                opacity: pressed || detectingLocation ? 0.6 : 1,
              },
            ]}
            onPress={useCurrentLocation}
            disabled={detectingLocation}
          >
            <MaterialCommunityIcons
              name="crosshairs-gps"
              size={20}
              color={location ? c.safe : c.trufaDeep}
            />
            <Text
              style={[styles.currentLocText, { color: c.ink }]}
              numberOfLines={2}
            >
              {detectingLocation
                ? "Detectando..."
                : location?.address
                  ? location.address
                  : "Usar mi ubicación actual"}
            </Text>
            {location && (
              <MaterialCommunityIcons
                name="check-circle"
                size={18}
                color={c.safe}
              />
            )}
          </Pressable>
        </View>

        {orDivider}

        <LocationPickerField
          label="Seleccionar en el mapa"
          placeholder="Toca para abrir el mapa"
          value={location}
          onChange={setLocation}
        />

        {orDivider}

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

        {error && <FormNote message={error} />}
      </Animated.View>
    </FormScaffold>
  );
}

const styles = StyleSheet.create({
  footerButton: {
    flex: 1,
  },
  group: {
    gap: 20,
  },
  locHead: {
    gap: 8,
  },
  currentLocBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 56,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  currentLocText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
  },
  orDivider: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  orLine: {
    flex: 1,
    height: 1,
  },
});
