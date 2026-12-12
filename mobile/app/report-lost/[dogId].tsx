import React, { useState } from "react";
import { View, StyleSheet, Alert, Share } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import {
  Button,
  Field,
  FormScaffold,
  Mono,
} from "../../src/components/passport";
import { InfoTip } from "../../src/components/InfoTip";
import { DatePickerField } from "../../src/components/DatePickerField";
import {
  LocationPickerField,
  LocationValue,
} from "../../src/components/LocationPickerField";
import { LocationSearchField } from "../../src/components/LocationSearchField";
import { useAppTheme } from "../../src/theme";
import { dogsApi } from "../../src/api/dogs";
import {
  lostReportsApi,
  CreateLostReportPayload,
} from "../../src/api/lostReports";
import { queryKeys } from "../../src/lib/queryClient";
import { useTranslation } from "../../src/i18n";

export default function ReportLostScreen() {
  const { dogId } = useLocalSearchParams<{ dogId: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { t } = useTranslation();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();

  const [location, setLocation] = useState<LocationValue | undefined>(
    undefined,
  );
  const [whenDate, setWhenDate] = useState<Date | undefined>(undefined);
  const [description, setDescription] = useState("");
  const [reward, setReward] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const { data: apiDog } = useQuery({
    queryKey: queryKeys.dog(dogId),
    queryFn: () => dogsApi.getById(dogId),
    enabled: !!dogId,
  });

  const dogName = apiDog?.name ?? "tu perro";

  const submit = async () => {
    if (!location) {
      Alert.alert(
        "Falta ubicación",
        "Selecciona la última ubicación conocida.",
      );
      return;
    }
    setSubmitting(true);
    try {
      const rewardNumber = reward ? Number(reward) : undefined;
      const payload: CreateLostReportPayload = {
        dogId,
        description: description || undefined,
        lastSeenLatitude: location.latitude,
        lastSeenLongitude: location.longitude,
        lastSeenAddress: location.address,
        lastSeenAt: whenDate ? whenDate.toISOString() : undefined,
        rewardOffered:
          rewardNumber !== undefined && !isNaN(rewardNumber)
            ? rewardNumber
            : undefined,
      };
      await lostReportsApi.create(payload);
      qc.invalidateQueries({ queryKey: queryKeys.dogs });
      qc.invalidateQueries({ queryKey: queryKeys.dog(dogId) });
      qc.invalidateQueries({ queryKey: queryKeys.lostReports });
      qc.invalidateQueries({ queryKey: queryKeys.lostReportsMine });
      Alert.alert("Alerta activada", "Tu comunidad ya está notificada.");
      router.replace("/(tabs)");
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "No pudimos crear el reporte");
    } finally {
      setSubmitting(false);
    }
  };

  const shareReport = async () => {
    try {
      await Share.share({
        message: `🚨 ${dogName} está perdido en ${location?.address || "ubicación desconocida"}. Si lo ves, ayúdame a contactar. — Vía Trufa ID`,
      });
    } catch {}
  };

  const enter = (delay: number) =>
    reduced ? undefined : FadeInDown.delay(delay).springify().damping(18);

  return (
    <FormScaffold
      caption="Alerta comunitaria"
      title="Reportar perdido"
      subtitle={`Estamos a punto de notificar a tu comunidad sobre la desaparición de ${dogName}. Asegúrate de incluir información clara.`}
      onBack={() => {
        if (router.canGoBack()) router.back();
      }}
      footer={
        <View style={styles.footer}>
          <Button
            label={submitting ? "Activando..." : "Activar alerta ahora"}
            icon="alert-circle-outline"
            onPress={submit}
            loading={submitting}
          />
          <Button
            label="Compartir en redes sociales"
            icon="share-variant"
            variant="outline"
            onPress={shareReport}
          />
        </View>
      }
    >
      <Animated.View entering={enter(0)} style={styles.group}>
        <LocationPickerField
          label="Última ubicación conocida"
          required
          placeholder="Selecciona en el mapa"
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
          placeholder="Ej: Parque O'Higgins, Santiago"
        />
      </Animated.View>

      <Animated.View entering={enter(80)} style={styles.group}>
        <DatePickerField
          label="¿Cuándo se perdió?"
          placeholder="Selecciona fecha y hora"
          mode="datetime"
          value={whenDate}
          onChange={setWhenDate}
        />

        <Field
          label="Descripción"
          placeholder="Cómo iba vestido, comportamiento, etc."
          multiline
          numberOfLines={5}
          autoCapitalize="sentences"
          value={description}
          onChangeText={setDescription}
        />

        <Field
          label={t("reportLost.form.rewardLabel")}
          icon="cash"
          keyboardType="numeric"
          placeholder={t("reportLost.form.rewardPlaceholder")}
          value={reward}
          onChangeText={setReward}
        />

        <InfoTip
          tone="blue"
          title="¿Qué sucederá después?"
          body="Notificaremos a usuarios cercanos, mostraremos a tu perro en el mapa y en la comunidad. Recibirás avisos cuando alguien lo vea."
        />
      </Animated.View>
    </FormScaffold>
  );
}

const styles = StyleSheet.create({
  footer: {
    flex: 1,
    gap: 10,
  },
  group: {
    gap: 20,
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
