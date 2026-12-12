import React from "react";
import {
  View,
  StyleSheet,
  Image,
  Pressable,
  Share,
  Linking,
  Alert,
  Text,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import MapView, { Marker } from "react-native-maps";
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
import { lostReportsApi } from "../../src/api/lostReports";
import { computeAgeYears } from "../../src/api/dogs";
import { usePreferencesStore } from "../../src/store/preferences";
import { queryKeys } from "../../src/lib/queryClient";
import { haptics } from "../../src/lib/haptics";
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

const sizeLabel: Record<string, Record<string, string>> = {
  es: { SMALL: "Pequeño", MEDIUM: "Mediano", LARGE: "Grande" },
  en: { SMALL: "Small", MEDIUM: "Medium", LARGE: "Large" },
};

const sexLabel: Record<string, Record<string, string>> = {
  es: { MALE: "Macho", FEMALE: "Hembra", UNKNOWN: "—" },
  en: { MALE: "Male", FEMALE: "Female", UNKNOWN: "—" },
};

function statusVariant(status: string): "lost" | "found" | "safe" {
  if (status === "RESOLVED") return "found";
  if (status === "ACTIVE") return "lost";
  return "safe";
}

// Same labels the status badge showed before the redesign.
const statusText: Record<"lost" | "found" | "safe", string> = {
  lost: "Perdido",
  found: "Encontrado",
  safe: "Seguro",
};

export default function ReportDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const locale = usePreferencesStore((s) => s.locale);
  const insets = useSafeAreaInsets();
  const { c, mode } = useAppTheme();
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

  const { data: report, isLoading } = useQuery({
    queryKey: queryKeys.lostReport(id),
    queryFn: () => lostReportsApi.getById(id),
  });

  const goBack = () => {
    if (router.canGoBack()) router.back();
  };

  if (isLoading || !report) {
    return (
      <View style={[styles.loading, { backgroundColor: c.paper }]}>
        <NosePrint seed={5} size={110} color={c.trufaDeep} />
        <Mono color={c.inkFaint} style={styles.loadingText}>
          CARGANDO REPORTE
        </Mono>
        <View
          style={[styles.header, { top: insets.top + 8 }]}
          pointerEvents="box-none"
        >
          <CircleButton
            icon="arrow-left"
            label="Volver"
            tone="line"
            onPress={goBack}
          />
        </View>
      </View>
    );
  }

  const dog = report.dog;
  const loc = report.lastSeenLocation;
  const owner = report.owner;
  const sightings = (report as any).sightings ?? [];

  const breedName = dog?.breed
    ? locale === "en"
      ? (dog.breed.nameEn ?? dog.breed.nameEs)
      : dog.breed.nameEs
    : dog?.mixedBreed
      ? locale === "es"
        ? "Mestizo"
        : "Mixed"
      : "—";

  const colorName = dog?.color
    ? locale === "en"
      ? (dog.color.nameEn ?? dog.color.nameEs)
      : dog.color.nameEs
    : "—";

  const age = computeAgeYears(dog?.birthDate);
  const ageText =
    age !== undefined
      ? age === 0
        ? locale === "es"
          ? "Cachorro"
          : "Puppy"
        : `${age} ${age === 1 ? (locale === "es" ? "año" : "year") : locale === "es" ? "años" : "years"}`
      : "—";

  const heroPhoto = dog?.photoUrl;

  const shareReport = async () => {
    const name = dog?.name ?? "Perro";
    try {
      await Share.share({
        message: `🚨 ${name} está perdido. Por favor ayuda a difundir. — Vía Trufa ID`,
      });
    } catch {}
  };

  const callOwner = () => {
    const phone = owner?.phone;
    if (!phone) {
      Alert.alert("Sin teléfono", "El dueño no tiene teléfono registrado.");
      return;
    }
    Linking.openURL(`tel:${phone}`).catch(() =>
      Alert.alert("Error", "No se pudo abrir el marcador."),
    );
  };

  const variant = statusVariant(report.status);
  const statusColor =
    variant === "lost" ? c.lost : variant === "found" ? c.found : c.safe;
  const isActive = report.status === "ACTIVE";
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
        contentContainerStyle={{
          paddingBottom: insets.bottom + (isActive ? 124 : 32),
        }}
      >
        {/* ── Hero ── */}
        <View style={styles.hero}>
          <Animated.View style={[StyleSheet.absoluteFill, heroStyle]}>
            {heroPhoto ? (
              <Image
                source={{ uri: heroPhoto }}
                style={styles.heroImage}
                accessibilityLabel={dog?.name ?? "Perro"}
              />
            ) : (
              <View
                style={[
                  styles.heroImage,
                  styles.heroPlaceholder,
                  { backgroundColor: c.paperSunk },
                ]}
              >
                <NosePrint
                  seed={seedFromId(report.id)}
                  size={150}
                  color={c.inkFaint}
                />
              </View>
            )}
          </Animated.View>
        </View>

        {/* ── Report sheet ── */}
        <View style={[styles.sheet, { backgroundColor: c.paper }]}>
          <View style={styles.titleRow}>
            <View style={styles.titleCol}>
              <Mono color={c.inkFaint}>REPORTE DE BÚSQUEDA</Mono>
              <Text
                style={[styles.dogName, { color: c.ink }]}
                numberOfLines={2}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                {dog?.name ?? "Perro"}
              </Text>
            </View>
            <View style={styles.stampWrap}>
              <Stamp
                label={statusText[variant]}
                color={statusColor}
                landKey={report.status}
                delay={420}
              />
            </View>
          </View>

          {/* Last seen panel */}
          <Animated.View
            entering={enter(0)}
            style={[styles.panel, { backgroundColor: c.panel }]}
          >
            <Mono color={c.onPanelMuted}>VISTO POR ÚLTIMA VEZ</Mono>
            <Text style={[styles.panelValue, { color: c.onPanel }]}>
              {report.lastSeenAt
                ? new Date(report.lastSeenAt).toLocaleString("es-CL")
                : "—"}
            </Text>
            {loc?.addressText && (
              <View style={[styles.panelPlace, { borderColor: c.panelRule }]}>
                <MaterialCommunityIcons
                  name="map-marker-outline"
                  size={18}
                  color={c.trufa}
                />
                <Text style={[styles.panelPlaceText, { color: c.onPanel }]}>
                  {loc.addressText}
                </Text>
              </View>
            )}
          </Animated.View>

          {/* Data grid */}
          <Animated.View entering={enter(1)} style={styles.section}>
            <Mono color={c.inkFaint}>INFORMACIÓN</Mono>
            <View style={[styles.grid, { borderColor: c.rule }]}>
              <DataField label="Raza" value={breedName} />
              <DataField label="Edad" value={ageText} />
              <View style={[styles.gridRule, { backgroundColor: c.rule }]} />
              <DataField label="Color" value={colorName} />
              <DataField
                label="Tamaño"
                value={
                  dog?.size
                    ? ((sizeLabel[locale] ?? sizeLabel.es)[dog.size] ?? "—")
                    : "—"
                }
              />
              {dog?.sex && (
                <>
                  <View
                    style={[styles.gridRule, { backgroundColor: c.rule }]}
                  />
                  <DataField
                    label="Sexo"
                    value={(sexLabel[locale] ?? sexLabel.es)[dog.sex] ?? "—"}
                  />
                </>
              )}
            </View>
          </Animated.View>

          {report.description && (
            <Animated.View entering={enter(2)} style={styles.section}>
              <Mono color={c.inkFaint}>DESCRIPCIÓN</Mono>
              <Text style={[styles.paragraph, { color: c.inkMuted }]}>
                {report.description}
              </Text>
            </Animated.View>
          )}

          {/* Mini map */}
          {loc && (
            <Animated.View entering={enter(3)} style={styles.section}>
              <Mono color={c.inkFaint}>ÚLTIMA UBICACIÓN</Mono>
              <View style={[styles.mapWrap, { borderColor: c.rule }]}>
                <MapView
                  style={styles.map}
                  userInterfaceStyle={mode}
                  initialRegion={{
                    latitude: loc.latitude,
                    longitude: loc.longitude,
                    latitudeDelta: 0.01,
                    longitudeDelta: 0.01,
                  }}
                  pitchEnabled={false}
                  rotateEnabled={false}
                  scrollEnabled={false}
                  zoomEnabled={false}
                >
                  <Marker
                    coordinate={{
                      latitude: loc.latitude,
                      longitude: loc.longitude,
                    }}
                    pinColor={c.lost}
                  />
                </MapView>
              </View>
            </Animated.View>
          )}

          {/* Sightings */}
          <Animated.View entering={enter(4)} style={styles.section}>
            <Mono color={c.inkFaint}>
              {`Avistamientos (${sightings.length})`.toUpperCase()}
            </Mono>
            {sightings.length === 0 ? (
              <View style={[styles.empty, { borderColor: c.rule }]}>
                <MaterialCommunityIcons
                  name="map-marker-question"
                  size={30}
                  color={c.inkFaint}
                />
                <Text style={[styles.emptyText, { color: c.inkMuted }]}>
                  Aún no hay avistamientos
                </Text>
              </View>
            ) : (
              <View style={[styles.sightings, { borderColor: c.rule }]}>
                {sightings.map((s: any) => (
                  <View
                    key={s.id}
                    style={[styles.sighting, { borderColor: c.rule }]}
                  >
                    <View style={styles.sightingMeta}>
                      {s.user?.name && (
                        <Mono color={c.trufaDeep}>
                          {String(s.user.name).toUpperCase()}
                        </Mono>
                      )}
                      <Mono color={c.inkFaint}>
                        {new Date(s.createdAt).toLocaleString("es-CL")}
                      </Mono>
                    </View>
                    <Text style={[styles.sightingComment, { color: c.ink }]}>
                      {s.notes ?? s.comment ?? "Avistamiento reportado"}
                    </Text>
                    {s.location?.addressText && (
                      <View style={styles.sightingLocationRow}>
                        <MaterialCommunityIcons
                          name="map-marker-outline"
                          size={15}
                          color={c.inkMuted}
                        />
                        <Text
                          style={[
                            styles.sightingLocation,
                            { color: c.inkMuted },
                          ]}
                          numberOfLines={1}
                        >
                          {s.location.addressText}
                        </Text>
                      </View>
                    )}
                    {s.image?.url && (
                      <Image
                        source={{ uri: s.image.url }}
                        style={[
                          styles.sightingImage,
                          { backgroundColor: c.paperSunk },
                        ]}
                      />
                    )}
                    {s.location && (
                      <View
                        style={[
                          styles.sightingMapWrap,
                          { borderColor: c.rule },
                        ]}
                      >
                        <MapView
                          style={styles.map}
                          userInterfaceStyle={mode}
                          initialRegion={{
                            latitude: s.location.latitude,
                            longitude: s.location.longitude,
                            latitudeDelta: 0.005,
                            longitudeDelta: 0.005,
                          }}
                          pitchEnabled={false}
                          rotateEnabled={false}
                          scrollEnabled={false}
                          zoomEnabled={false}
                        >
                          <Marker
                            coordinate={{
                              latitude: s.location.latitude,
                              longitude: s.location.longitude,
                            }}
                            pinColor={c.trufa}
                          />
                        </MapView>
                      </View>
                    )}
                  </View>
                ))}
              </View>
            )}
          </Animated.View>

          {/* Owner */}
          {owner && (
            <Animated.View entering={enter(5)} style={styles.section}>
              <Mono color={c.inkFaint}>CONTACTAR AL DUEÑO</Mono>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Contactar al dueño. ${owner.name}`}
                onPress={() => {
                  haptics.tap();
                  callOwner();
                }}
                style={({ pressed }) => [
                  styles.ownerRow,
                  { borderColor: c.rule, opacity: pressed ? 0.6 : 1 },
                ]}
              >
                <MaterialCommunityIcons
                  name="phone-outline"
                  size={26}
                  color={c.trufa}
                />
                <View style={styles.ownerText}>
                  <Text style={[styles.ownerName, { color: c.ink }]}>
                    {owner.name}
                  </Text>
                  <Text style={[styles.ownerPhone, { color: c.inkMuted }]}>
                    {owner.phone ?? owner.email ?? "—"}
                  </Text>
                </View>
                <MaterialCommunityIcons
                  name="arrow-right"
                  size={20}
                  color={c.inkFaint}
                />
              </Pressable>
            </Animated.View>
          )}
        </View>
      </Animated.ScrollView>

      {/* Footer CTA */}
      {report.status === "ACTIVE" && (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: c.paper,
              borderColor: c.rule,
              paddingBottom: insets.bottom + 12,
            },
          ]}
        >
          <Button
            label="Reportar avistamiento"
            icon="eye-plus"
            variant="accent"
            onPress={() =>
              router.push({
                pathname: "/report-sighting",
                params: { reportId: id },
              })
            }
          />
        </View>
      )}

      {/* Floating header */}
      <View
        style={[styles.header, { top: insets.top + 8 }]}
        pointerEvents="box-none"
      >
        <CircleButton
          icon="arrow-left"
          label="Volver"
          tone="glass"
          onPress={goBack}
        />
        <CircleButton
          icon="share-variant"
          label="Compartir reporte"
          tone="glass"
          onPress={shareReport}
        />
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
  stampWrap: { marginTop: 22 },
  panel: { marginTop: 24, borderRadius: 28, padding: 22 },
  panelValue: { fontFamily: fonts.monoMedium, fontSize: 20, marginTop: 6 },
  panelPlace: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  panelPlaceText: {
    flex: 1,
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
    lineHeight: 21,
  },
  section: { marginTop: 28 },
  grid: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  gridRule: { width: "100%", height: 1 },
  paragraph: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    marginTop: 8,
  },
  mapWrap: {
    marginTop: 10,
    height: 180,
    borderRadius: 22,
    borderWidth: 1,
    overflow: "hidden",
  },
  map: { flex: 1 },
  empty: {
    marginTop: 10,
    alignItems: "center",
    paddingVertical: 28,
    gap: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  emptyText: { fontFamily: fonts.body, fontSize: 15 },
  sightings: { marginTop: 10, borderTopWidth: 1 },
  sighting: { paddingVertical: 16, gap: 8, borderBottomWidth: 1 },
  sightingMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 12,
    rowGap: 2,
  },
  sightingComment: {
    fontFamily: fonts.bodyMedium,
    fontSize: 16,
    lineHeight: 23,
  },
  sightingLocationRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  sightingLocation: { flex: 1, fontFamily: fonts.body, fontSize: 14 },
  sightingImage: {
    width: "100%",
    height: 180,
    borderRadius: 22,
    marginTop: 4,
  },
  sightingMapWrap: {
    height: 120,
    borderRadius: 22,
    borderWidth: 1,
    overflow: "hidden",
    marginTop: 4,
  },
  ownerRow: {
    marginTop: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    minHeight: 76,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  ownerText: { flex: 1, minWidth: 0 },
  ownerName: { fontFamily: fonts.heading, fontSize: 18 },
  ownerPhone: { fontFamily: fonts.body, fontSize: 14, marginTop: 2 },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  header: {
    position: "absolute",
    left: 20,
    right: 20,
    flexDirection: "row",
    justifyContent: "space-between",
  },
});
