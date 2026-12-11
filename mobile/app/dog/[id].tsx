import React, { useState } from "react";
import { Alert, Image, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  Extrapolation,
  FadeInDown,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { fonts, useAppTheme } from "../../src/theme";
import { dogsApi, mapApiDogToDog } from "../../src/api/dogs";
import { lostReportsApi } from "../../src/api/lostReports";
import { queryKeys } from "../../src/lib/queryClient";
import { usePreferencesStore } from "../../src/store/preferences";
import { useTranslation } from "../../src/i18n";
import {
  Button,
  CircleButton,
  DataField,
  Mono,
  NosePrint,
  Stamp,
  seedFromId,
} from "../../src/components/passport";

const HERO_HEIGHT = 400;

export default function DogDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const locale = usePreferencesStore((s) => s.locale);
  const { t } = useTranslation();
  const [deleting, setDeleting] = useState(false);
  const [resolving, setResolving] = useState(false);
  const insets = useSafeAreaInsets();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const scrollY = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  // Parallax: the photo moves at half speed and stretches on overscroll.
  const heroStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: interpolate(
          scrollY.value,
          [-200, 0, HERO_HEIGHT],
          [-100, 0, HERO_HEIGHT * 0.45],
          Extrapolation.CLAMP,
        ),
      },
      {
        scale: interpolate(
          scrollY.value,
          [-200, 0],
          [1.5, 1],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  const { data: apiDog, isLoading } = useQuery({
    queryKey: queryKeys.dog(id),
    queryFn: () => dogsApi.getById(id),
  });

  const dog = apiDog ? mapApiDogToDog(apiDog, locale) : undefined;

  const confirmResolve = () => {
    Alert.alert(
      t("reportLost.markAsFoundConfirmTitle"),
      t("reportLost.markAsFoundConfirmBody"),
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: t("reportLost.markAsFoundConfirmCta"),
          onPress: async () => {
            setResolving(true);
            try {
              const { items: mine } = await lostReportsApi.listMine({
                take: 100,
              });
              const active = mine.find(
                (r) => r.dogId === id && r.status === "ACTIVE",
              );
              if (!active) {
                Alert.alert("Error", t("reportLost.markAsFoundErrorNoReport"));
                return;
              }
              await lostReportsApi.resolve(active.id);
              qc.invalidateQueries({ queryKey: queryKeys.dogs });
              qc.invalidateQueries({ queryKey: queryKeys.dog(id) });
              qc.invalidateQueries({ queryKey: queryKeys.lostReports });
              qc.invalidateQueries({ queryKey: queryKeys.lostReportsMine });
              Alert.alert("Listo", t("reportLost.markAsFoundSuccess"));
            } catch (e: any) {
              Alert.alert(
                "Error",
                e?.message ?? "No pudimos actualizar la alerta",
              );
            } finally {
              setResolving(false);
            }
          },
        },
      ],
    );
  };

  const confirmDelete = () => {
    Alert.alert(
      "Eliminar perro",
      `¿Seguro que quieres eliminar a ${dog?.name ?? "este perro"}? Esta acción no se puede deshacer.`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              await dogsApi.remove(id);
              qc.invalidateQueries({ queryKey: queryKeys.dogs });
              qc.removeQueries({ queryKey: queryKeys.dog(id) });
              router.back();
            } catch (e: any) {
              Alert.alert(
                "Error",
                e?.message ?? "No pudimos eliminar el perro",
              );
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  };

  if (isLoading || !dog || !apiDog) {
    return (
      <View style={[styles.loading, { backgroundColor: c.paper }]}>
        <NosePrint seed={5} size={110} color={c.trufaDeep} />
        <Mono color={c.inkFaint} style={styles.loadingText}>
          CARGANDO PASAPORTE
        </Mono>
      </View>
    );
  }

  const isLost = dog.status === "lost";
  const code = dog.id.replace(/-/g, "").slice(0, 4).toUpperCase();
  const registered = new Date(apiDog.createdAt);
  const registeredLabel = Number.isNaN(registered.getTime())
    ? undefined
    : registered.toLocaleDateString(locale === "en" ? "en-US" : "es-CL", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
  const sexLabel =
    dog.sex === "male" ? "Macho" : dog.sex === "female" ? "Hembra" : "—";
  const ageLabel =
    dog.age == null
      ? "—"
      : dog.age < 1
        ? "Menos de 1 año"
        : `${dog.age} ${dog.age === 1 ? "año" : "años"}`;
  const sizeLabel =
    dog.size === "small"
      ? "Pequeño"
      : dog.size === "medium"
        ? "Mediano"
        : dog.size === "large"
          ? "Grande"
          : "—";
  const enter = (i: number) =>
    reduced
      ? undefined
      : FadeInDown.delay(120 + i * 70)
          .springify()
          .damping(20)
          .stiffness(170);

  return (
    <View style={[styles.screen, { backgroundColor: c.paper }]}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        {/* ── Hero ── */}
        <View style={styles.hero}>
          <Animated.View style={[StyleSheet.absoluteFill, heroStyle]}>
            {dog.photo ? (
              <Image
                source={{ uri: dog.photo }}
                style={styles.heroImage}
                accessibilityLabel={dog.name}
              />
            ) : (
              <View
                style={[
                  styles.heroImage,
                  styles.heroPlaceholder,
                  { backgroundColor: c.paperSunk },
                ]}
              >
                <MaterialCommunityIcons
                  name="dog"
                  size={88}
                  color={c.inkFaint}
                />
              </View>
            )}
          </Animated.View>
        </View>

        {/* ── Passport sheet ── */}
        <View style={[styles.sheet, { backgroundColor: c.paper }]}>
          <View style={styles.titleRow}>
            <View style={styles.titleCol}>
              <Mono color={c.inkFaint}>PASAPORTE CANINO</Mono>
              <Text
                style={[styles.dogName, { color: c.ink }]}
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                {dog.name}
              </Text>
              {!!dog.breed && (
                <Text style={[styles.dogBreed, { color: c.inkMuted }]}>
                  {dog.breed}
                </Text>
              )}
            </View>
            <View style={styles.stampWrap}>
              <Stamp
                label={isLost ? "Perdido" : "Seguro"}
                color={isLost ? c.lost : c.safe}
                landKey={dog.status}
                delay={420}
              />
            </View>
          </View>

          {/* Biometric panel */}
          <Animated.View
            entering={enter(0)}
            style={[styles.bioPanel, { backgroundColor: c.panel }]}
          >
            <View style={styles.bioRow}>
              <View style={styles.bioText}>
                <Mono color={c.onPanelMuted}>HUELLA NASAL</Mono>
                <Text style={[styles.bioId, { color: c.onPanel }]}>
                  TRF-{code}
                </Text>
                <View style={styles.bioFields}>
                  {!!dog.microchip && (
                    <View>
                      <Mono color={c.onPanelMuted}>MICROCHIP</Mono>
                      <Text style={[styles.bioValue, { color: c.onPanel }]}>
                        {dog.microchip}
                      </Text>
                    </View>
                  )}
                  {!!registeredLabel && (
                    <View>
                      <Mono color={c.onPanelMuted}>REGISTRO</Mono>
                      <Text style={[styles.bioValue, { color: c.onPanel }]}>
                        {registeredLabel.toUpperCase()}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
              <NosePrint
                seed={seedFromId(dog.id)}
                size={112}
                color={c.trufa}
                delay={300}
              />
            </View>
            <Mono
              color={c.onPanelMuted}
              style={[styles.mrz, { borderColor: c.panelRule }]}
            >
              {`TRF<${dog.name.toUpperCase().replace(/\s+/g, "<")}<<<<<<<<${code}`}
            </Mono>
          </Animated.View>

          {/* Data grid */}
          <Animated.View
            entering={enter(1)}
            style={[styles.grid, { borderColor: c.rule }]}
          >
            <DataField label="Sexo" value={sexLabel} />
            <DataField label="Edad" value={ageLabel} />
            <View style={[styles.gridRule, { backgroundColor: c.rule }]} />
            <DataField label="Color" value={dog.color ?? "—"} />
            <DataField label="Tamaño" value={sizeLabel} />
          </Animated.View>

          {!!apiDog.notes && (
            <Animated.View entering={enter(2)} style={styles.notes}>
              <Mono color={c.inkFaint}>NOTAS</Mono>
              <Text style={[styles.paragraph, { color: c.inkMuted }]}>
                {apiDog.notes}
              </Text>
            </Animated.View>
          )}

          {/* Actions */}
          <Animated.View entering={enter(3)} style={styles.actions}>
            <Button
              label="Actualizar trufa"
              icon="line-scan"
              variant="accent"
              onPress={() =>
                router.push({
                  pathname: "/scan/nose",
                  params: { dogId: dog.id },
                })
              }
            />
            {isLost ? (
              <Button
                label={
                  resolving
                    ? t("reportLost.markAsFoundUpdating")
                    : t("reportLost.markAsFound")
                }
                icon="check-circle-outline"
                variant="safe"
                loading={resolving}
                onPress={confirmResolve}
              />
            ) : (
              <Button
                label="Reportar perdido"
                icon="alert-circle-outline"
                variant="danger"
                onPress={() =>
                  router.push({
                    pathname: "/report-lost/[dogId]",
                    params: { dogId: dog.id },
                  })
                }
              />
            )}
            <Button
              label={deleting ? "Eliminando..." : "Eliminar este perro"}
              icon="trash-can-outline"
              variant="outline"
              disabled={deleting}
              onPress={confirmDelete}
            />
          </Animated.View>
        </View>
      </Animated.ScrollView>

      {/* Floating header */}
      <View
        style={[styles.header, { top: insets.top + 8 }]}
        pointerEvents="box-none"
      >
        <CircleButton
          icon="arrow-left"
          label="Volver"
          tone="glass"
          onPress={() => router.back()}
        />
        <View style={styles.headerActions}>
          <CircleButton
            icon="pencil-outline"
            label="Editar perro"
            tone="glass"
            onPress={() =>
              router.push({
                pathname: "/dog/edit/[id]",
                params: { id: dog.id },
              })
            }
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  loadingText: { marginTop: 16 },
  hero: { height: HERO_HEIGHT, overflow: "hidden" },
  heroImage: { width: "100%", height: "100%" },
  heroPlaceholder: { alignItems: "center", justifyContent: "center" },
  sheet: {
    marginTop: -32,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 28,
  },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  titleCol: { flex: 1, minWidth: 0 },
  dogName: {
    fontFamily: fonts.display,
    fontSize: 46,
    lineHeight: 50,
    marginTop: 4,
  },
  dogBreed: { fontFamily: fonts.bodyMedium, fontSize: 16, marginTop: 2 },
  stampWrap: { marginTop: 22 },
  bioPanel: { marginTop: 24, borderRadius: 28, padding: 22 },
  bioRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  bioText: { flex: 1, minWidth: 0 },
  bioId: { fontFamily: fonts.monoMedium, fontSize: 24, marginTop: 6 },
  bioFields: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 24,
    rowGap: 12,
    marginTop: 16,
  },
  bioValue: { fontFamily: fonts.monoMedium, fontSize: 13, marginTop: 3 },
  mrz: { marginTop: 18, paddingTop: 14, borderTopWidth: 1, letterSpacing: 1.6 },
  grid: {
    marginTop: 24,
    flexDirection: "row",
    flexWrap: "wrap",
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  gridRule: { width: "100%", height: 1 },
  notes: { marginTop: 24 },
  paragraph: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    marginTop: 8,
  },
  actions: { marginTop: 28, gap: 12 },
  header: {
    position: "absolute",
    left: 20,
    right: 20,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  headerActions: { flexDirection: "row", gap: 8 },
});
