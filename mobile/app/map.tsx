import React, { Component, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  ScrollView,
  Image,
  Linking,
  Text,
} from "react-native";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import { useRouter } from "expo-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import ClusteredMapView from "react-native-map-clustering";
import MapView, { Marker, Region } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Location from "expo-location";
import {
  LocationSearchField,
  SelectedLocation,
} from "../src/components/LocationSearchField";
import { Chip, CircleButton, Mono } from "../src/components/passport";
import { haptics } from "../src/lib/haptics";
import { fonts, useAppTheme } from "../src/theme";
import {
  lostReportsApi,
  mapApiLostReportToMapPin,
  haversineKm,
  PublicStatusParam,
} from "../src/api/lostReports";
import {
  sightingsApi,
  mapSightingToMapPin,
  PublicSightingStatusParam,
} from "../src/api/sightings";
import { usePreferencesStore } from "../src/store/preferences";
import { MapPin } from "../src/types";

type Filter = "all" | "lost" | "found" | "sighting";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Activos" },
  { value: "lost", label: "Perdidos" },
  { value: "sighting", label: "Avistados" },
  { value: "found", label: "Encontrados" },
];

const WORLD_REGION: Region = {
  latitude: 20,
  longitude: 0,
  latitudeDelta: 80,
  longitudeDelta: 80,
};

const MAX_LATITUDE_DELTA = 2;
const MAP_PAGE_SIZE = 200;
const CAROUSEL_MAX = 10;

const normLng = (x: number) => ((x + 540) % 360) - 180;

const statusParam = (f: Filter): PublicStatusParam =>
  f === "found" ? "resolved" : "active";

const sightingStatusParam = (f: Filter): PublicSightingStatusParam =>
  f === "found" ? "found" : "active";

function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

class MapErrorBoundary extends Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error("MAP CRASH:", error.message);
    console.error("MAP STACK:", error.stack);
  }

  render() {
    if (this.state.error) {
      return <MapErrorView error={this.state.error} />;
    }
    return this.props.children;
  }
}

function MapErrorView({ error }: { error: Error }) {
  const { c } = useAppTheme();
  return (
    <View style={[styles.errorWrap, { backgroundColor: c.paper }]}>
      <Text style={[styles.errorTitle, { color: c.ink }]}>
        Error en el mapa
      </Text>
      <Text style={[styles.errorMessage, { color: c.lost }]}>
        {error.message}
      </Text>
      <Mono color={c.inkFaint} style={styles.errorStack}>
        {error.stack?.slice(0, 500)}
      </Mono>
    </View>
  );
}

export default function MapScreenWrapper() {
  return (
    <MapErrorBoundary>
      <MapScreenInner />
    </MapErrorBoundary>
  );
}

function MapScreenInner() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { c, mode } = useAppTheme();
  const reduced = useReducedMotion();
  const mapRef = useRef<MapView | null>(null);
  const locale = usePreferencesStore((s) => s.locale);
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [userCoords, setUserCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [region, setRegion] = useState<Region | null>(null);
  const [searchedLocation, setSearchedLocation] =
    useState<SelectedLocation | null>(null);
  const [locationDenied, setLocationDenied] = useState(false);

  // Resolve initial region once: user position if granted, otherwise world view.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== "granted") {
          perm = await Location.requestForegroundPermissionsAsync();
        }
        if (perm.status !== "granted") {
          if (!cancelled) setLocationDenied(true);
        }
        if (perm.status === "granted") {
          const loc =
            (await Location.getLastKnownPositionAsync({})) ??
            (await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Low,
            }));
          if (!cancelled && loc) {
            const next = {
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
            };
            setUserCoords(next);
            setRegion({
              ...next,
              latitudeDelta: 0.08,
              longitudeDelta: 0.08,
            });
            return;
          }
        }
      } catch {}
      if (!cancelled) setRegion(WORLD_REGION);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const debouncedRegion = useDebouncedValue(region, 300);

  const zoomTooWide =
    !debouncedRegion || debouncedRegion.latitudeDelta > MAX_LATITUDE_DELTA;

  const bbox = useMemo(() => {
    if (!debouncedRegion || zoomTooWide) return null;
    const halfLat = debouncedRegion.latitudeDelta / 2;
    const halfLng = debouncedRegion.longitudeDelta / 2;
    const minLat = Math.max(-90, debouncedRegion.latitude - halfLat);
    const maxLat = Math.min(90, debouncedRegion.latitude + halfLat);
    const minLng = normLng(debouncedRegion.longitude - halfLng);
    const maxLng = normLng(debouncedRegion.longitude + halfLng);
    return { minLat, maxLat, minLng, maxLng };
  }, [debouncedRegion, zoomTooWide]);

  const statusParamValue = statusParam(filter);
  const sightingStatusValue = sightingStatusParam(filter);
  const showSightings = filter !== "lost";
  const showLostReports = filter !== "sighting";

  const { data: page } = useQuery({
    enabled: !!bbox && showLostReports,
    queryKey: [
      "lostReportsPublic",
      "map",
      bbox?.minLat,
      bbox?.maxLat,
      bbox?.minLng,
      bbox?.maxLng,
      statusParamValue,
    ],
    queryFn: () =>
      lostReportsApi.listPublic({
        ...(bbox ?? {}),
        status: statusParamValue,
        take: MAP_PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
  });

  const { data: sightingsPage } = useQuery({
    enabled: !!bbox && showSightings,
    queryKey: [
      "sightingsPublic",
      "map",
      bbox?.minLat,
      bbox?.maxLat,
      bbox?.minLng,
      bbox?.maxLng,
      sightingStatusValue,
    ],
    queryFn: () =>
      sightingsApi.listPublic({
        ...(bbox ?? {}),
        status: sightingStatusValue,
        take: MAP_PAGE_SIZE,
      }),
    placeholderData: keepPreviousData,
  });

  const apiReports = showLostReports ? (page?.items ?? []) : [];
  const apiSightings = showSightings ? (sightingsPage?.items ?? []) : [];
  const exceededCap =
    (showLostReports && page?.nextCursor != null) ||
    (showSightings && sightingsPage?.nextCursor != null);

  const pins = useMemo<MapPin[]>(() => {
    const reportPins = apiReports
      .map((r) => mapApiLostReportToMapPin(r, locale, userCoords))
      .filter((p): p is MapPin => p !== null);
    const sightingPins = apiSightings
      .map((s) => mapSightingToMapPin(s, locale, userCoords))
      .filter((p): p is MapPin => p !== null);
    return [...reportPins, ...sightingPins];
  }, [apiReports, apiSightings, locale, userCoords]);

  const carouselPins = useMemo(() => {
    if (!region) return [];
    const center = { latitude: region.latitude, longitude: region.longitude };
    return [...pins]
      .map((p) => ({
        pin: p,
        d: haversineKm(center, { latitude: p.lat, longitude: p.lng }),
      }))
      .sort((a, b) => a.d - b.d)
      .slice(0, CAROUSEL_MAX)
      .map((x) => x.pin);
  }, [pins, region]);

  const selectPin = (pin: MapPin) => {
    setSelectedId(pin.id);
    mapRef.current?.animateToRegion(
      {
        latitude: pin.lat,
        longitude: pin.lng,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      },
      400,
    );
  };

  const colorFor = (status: MapPin["status"]) =>
    status === "lost" ? c.lost : status === "sighting" ? c.trufaDeep : c.found;

  const badgeLabelFor = (status: MapPin["status"]) =>
    status === "lost"
      ? "Perdido"
      : status === "sighting"
        ? "Avistado"
        : "Encontrado";

  const headerSubtitle = zoomTooWide
    ? "Acerca el mapa para ver reportes"
    : exceededCap
      ? "Hay más reportes — acerca o filtra"
      : `${pins.length} en esta zona`;

  const floatShadow = [styles.floatShadow, { shadowColor: c.shadow }];

  return (
    <View style={[styles.screen, { backgroundColor: c.paperSunk }]}>
      {region && (
        <ClusteredMapView
          ref={mapRef}
          style={StyleSheet.absoluteFill}
          initialRegion={region}
          showsUserLocation
          userInterfaceStyle={mode}
          onRegionChangeComplete={(r: Region) => setRegion(r)}
          clusterColor={c.trufa}
          clusterTextColor={c.onTrufa}
          radius={40}
          minPoints={2}
        >
          {pins.map((p) => (
            <Marker
              key={p.id}
              coordinate={{ latitude: p.lat, longitude: p.lng }}
              onPress={() => selectPin(p)}
              tracksViewChanges={false}
            >
              <View
                style={[
                  styles.markerWrap,
                  {
                    borderColor: colorFor(p.status),
                    backgroundColor: c.paperRaised,
                    shadowColor: c.shadow,
                  },
                  selectedId === p.id && styles.markerSelected,
                ]}
              >
                {p.photo ? (
                  <Image source={{ uri: p.photo }} style={styles.markerImg} />
                ) : (
                  <MaterialCommunityIcons
                    name="dog"
                    size={20}
                    color={colorFor(p.status)}
                  />
                )}
              </View>
            </Marker>
          ))}
        </ClusteredMapView>
      )}

      {/* Floating header */}
      <View
        style={[styles.header, { paddingTop: insets.top + 8 }]}
        pointerEvents="box-none"
      >
        <View style={styles.headerRow} pointerEvents="box-none">
          <View style={floatShadow}>
            <CircleButton
              icon="arrow-left"
              label="Volver"
              tone="paper"
              onPress={() => router.back()}
            />
          </View>
          <View
            style={[
              styles.titlePill,
              floatShadow,
              { backgroundColor: c.paper, borderColor: c.rule },
            ]}
          >
            <Text
              style={[styles.headerTitle, { color: c.ink }]}
              numberOfLines={1}
              accessibilityRole="header"
            >
              Mapa de reportes
            </Text>
            <Mono color={c.inkMuted} style={styles.headerSub}>
              {headerSubtitle.toUpperCase()}
            </Mono>
          </View>
        </View>

        <LocationSearchField
          value={searchedLocation}
          onChange={(loc) => {
            setSearchedLocation(loc);
            if (loc) {
              mapRef.current?.animateToRegion(
                {
                  latitude: loc.latitude,
                  longitude: loc.longitude,
                  latitudeDelta: 0.05,
                  longitudeDelta: 0.05,
                },
                600,
              );
            }
          }}
          placeholder="Buscar dirección..."
          searchPlaceholder="Ej: Santiago, Madrid..."
        />

        {/* Filter chips, on a paper backing so they read over the map */}
        <View
          style={[
            styles.chipsBacking,
            floatShadow,
            { backgroundColor: c.paper, borderColor: c.rule },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipsScroll}
            contentContainerStyle={styles.chipsRow}
          >
            {FILTERS.map((f) => (
              <Chip
                key={f.value}
                label={f.label}
                active={filter === f.value}
                onPress={() => setFilter(f.value)}
              />
            ))}
          </ScrollView>
        </View>
      </View>

      {/* Location permission banner */}
      {locationDenied && zoomTooWide && (
        <View
          style={[
            styles.locationBanner,
            floatShadow,
            { backgroundColor: c.paper, borderColor: c.rule },
          ]}
        >
          <MaterialCommunityIcons
            name="map-marker-off"
            size={26}
            color={c.trufaDeep}
          />
          <View style={styles.locationBannerText}>
            <Text style={[styles.locationBannerTitle, { color: c.ink }]}>
              Ubicación desactivada
            </Text>
            <Text style={[styles.locationBannerDesc, { color: c.inkMuted }]}>
              Activa tu ubicación para ver los reportes de perros perdidos cerca
              de ti
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Activar ubicación"
            style={({ pressed }) => [
              styles.locationBannerBtn,
              { backgroundColor: c.action, opacity: pressed ? 0.7 : 1 },
            ]}
            onPress={() => Linking.openSettings()}
          >
            <Text style={[styles.locationBannerBtnText, { color: c.onAction }]}>
              Activar
            </Text>
          </Pressable>
        </View>
      )}

      {/* Bottom panel */}
      {carouselPins.length > 0 && !zoomTooWide && (
        <Animated.View
          entering={reduced ? undefined : FadeInDown.duration(280)}
          style={[
            styles.carouselWrap,
            floatShadow,
            {
              paddingBottom: insets.bottom + 20,
              backgroundColor: c.paper,
              borderColor: c.rule,
            },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: c.rule }]} />
          <Mono color={c.inkFaint} style={styles.panelCaption}>
            MÁS CERCANOS
          </Mono>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.carouselContent}
          >
            {carouselPins.map((p) => {
              const isSelected = selectedId === p.id;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${p.name}, ${badgeLabelFor(p.status)}, ${p.distanceKm} km`}
                  style={[
                    styles.miniCard,
                    {
                      backgroundColor: c.paperRaised,
                      borderColor: isSelected ? c.ink : c.rule,
                    },
                  ]}
                  onPress={() => {
                    haptics.selection();
                    selectPin(p);
                  }}
                >
                  {p.photo && (
                    <Image
                      source={{ uri: p.photo }}
                      style={[styles.miniImg, { backgroundColor: c.paperSunk }]}
                    />
                  )}
                  <View style={styles.miniInfo}>
                    <View style={styles.miniBadge}>
                      <View
                        style={[
                          styles.miniDot,
                          { backgroundColor: colorFor(p.status) },
                        ]}
                      />
                      <Mono color={colorFor(p.status)}>
                        {badgeLabelFor(p.status).toUpperCase()}
                      </Mono>
                    </View>
                    <Text
                      style={[styles.miniName, { color: c.ink }]}
                      numberOfLines={1}
                    >
                      {p.name}
                    </Text>
                    {p.breed && (
                      <Text
                        style={[styles.miniBreed, { color: c.inkMuted }]}
                        numberOfLines={1}
                      >
                        {p.breed}
                      </Text>
                    )}
                    <View style={styles.miniMeta}>
                      <MaterialCommunityIcons
                        name="map-marker-outline"
                        size={12}
                        color={c.inkFaint}
                      />
                      <Mono color={c.inkMuted}>{p.distanceKm} KM</Mono>
                    </View>
                  </View>
                  {p.status !== "sighting" && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Ver reporte de ${p.name}`}
                      style={({ pressed }) => [
                        styles.miniArrow,
                        { borderColor: c.rule, opacity: pressed ? 0.6 : 1 },
                      ]}
                      onPress={() =>
                        router.push({
                          pathname: "/report/[id]",
                          params: { id: p.id },
                        })
                      }
                    >
                      <MaterialCommunityIcons
                        name="arrow-right"
                        size={20}
                        color={c.ink}
                      />
                    </Pressable>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </Animated.View>
      )}

      {/* FAB */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Reportar un perro encontrado"
        style={({ pressed }) => [
          styles.fab,
          floatShadow,
          {
            bottom: insets.bottom + 200,
            backgroundColor: c.trufa,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
        onPress={() => {
          haptics.tap();
          router.push("/found-dog");
        }}
      >
        <MaterialCommunityIcons name="plus" size={26} color={c.onTrufa} />
      </Pressable>
    </View>
  );
}

// Layout only: colours are applied inline from the theme palette.
const styles = StyleSheet.create({
  screen: { flex: 1 },
  floatShadow: {
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },

  // Error fallback
  errorWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    gap: 10,
  },
  errorTitle: { fontFamily: fonts.display, fontSize: 24 },
  errorMessage: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
  },
  errorStack: { textAlign: "center", letterSpacing: 0, lineHeight: 14 },

  // Markers
  markerWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 3,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  markerSelected: {
    transform: [{ scale: 1.15 }],
    borderWidth: 4,
  },
  markerImg: { width: "100%", height: "100%" },

  // Header
  header: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    gap: 10,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  titlePill: {
    flex: 1,
    minHeight: 52,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 8,
    justifyContent: "center",
  },
  headerTitle: { fontFamily: fonts.display, fontSize: 19, lineHeight: 24 },
  headerSub: { marginTop: 2 },
  chipsBacking: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    borderRadius: 26,
    borderWidth: 1,
    overflow: "hidden",
  },
  chipsScroll: { flexGrow: 0 },
  chipsRow: { gap: 6, padding: 5, alignItems: "center" },

  // Bottom panel
  carouselWrap: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2 },
  panelCaption: { marginTop: 12, marginBottom: 10, paddingHorizontal: 20 },
  carouselContent: { paddingHorizontal: 16, gap: 10 },
  miniCard: {
    width: 288,
    minHeight: 88,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 22,
    borderWidth: 1,
    padding: 12,
  },
  miniImg: { width: 64, height: 64, borderRadius: 14 },
  miniInfo: { flex: 1 },
  miniBadge: { flexDirection: "row", alignItems: "center", gap: 6 },
  miniDot: { width: 6, height: 6, borderRadius: 3 },
  miniName: {
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 23,
    marginTop: 2,
  },
  miniBreed: { fontFamily: fonts.body, fontSize: 12, lineHeight: 16 },
  miniMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  miniArrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  // Location banner
  locationBanner: {
    position: "absolute",
    top: "45%",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  locationBannerText: { flex: 1 },
  locationBannerTitle: { fontFamily: fonts.heading, fontSize: 15 },
  locationBannerDesc: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  locationBannerBtn: {
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  locationBannerBtnText: { fontFamily: fonts.heading, fontSize: 14 },

  // FAB
  fab: {
    position: "absolute",
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
});
