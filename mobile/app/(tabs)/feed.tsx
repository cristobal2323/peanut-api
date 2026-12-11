import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import * as Location from "expo-location";
import { useAuthStore } from "../../src/store/auth";
import { MultiSelectField } from "../../src/components/MultiSelectField";
import {
  LocationSearchField,
  SelectedLocation,
} from "../../src/components/LocationSearchField";
import type { SelectOption } from "../../src/components/SearchableSelect";
import { fonts, useAppTheme, type Palette } from "../../src/theme";
import {
  lostReportsApi,
  mapApiLostReportToCommunityReport,
  PublicStatusParam,
} from "../../src/api/lostReports";
import {
  sightingsApi,
  mapSightingToCommunityReport,
  PublicSightingStatusParam,
} from "../../src/api/sightings";
import { breedsApi } from "../../src/api/breeds";
import { colorsApi } from "../../src/api/colors";
import { queryKeys } from "../../src/lib/queryClient";
import { usePreferencesStore } from "../../src/store/preferences";
import type { CommunityReport, ReportType } from "../../src/types";
import {
  Button,
  Chip,
  CircleButton,
  EmptyNote,
  Mono,
  NosePrint,
  Stamp,
  seedFromId,
} from "../../src/components/passport";

const STATUS: Record<
  ReportType,
  { label: string; tone: (c: Palette) => string }
> = {
  lost: { label: "Perdido", tone: (c) => c.lost },
  sighting: { label: "Avistado", tone: (c) => c.trufaDeep },
  found: { label: "Encontrado", tone: (c) => c.safe },
};

/** One report in the feed: photo, stamp and an editorial text block. */
function ReportEntry({
  item,
  onPress,
  children,
}: {
  item: CommunityReport;
  onPress?: () => void;
  children?: React.ReactNode;
}) {
  const { c } = useAppTheme();
  const status = STATUS[item.reportType];
  const meta = [
    timeAgo(item.createdAt),
    item.distanceKm != null ? `${item.distanceKm} km` : null,
  ]
    .filter(Boolean)
    .join("  ·  ");

  return (
    <View style={[styles.entry, { borderColor: c.rule }]}>
      <Pressable
        accessibilityRole={onPress ? "button" : undefined}
        accessibilityLabel={`${item.dogName}, ${status.label}. ${meta}`}
        disabled={!onPress}
        onPress={onPress}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
      >
        {item.photo ? (
          <Image source={{ uri: item.photo }} style={styles.photo} />
        ) : (
          <View
            style={[
              styles.photo,
              styles.photoFallback,
              { backgroundColor: c.paperSunk },
            ]}
          >
            <NosePrint
              seed={seedFromId(item.id)}
              size={120}
              color={c.inkFaint}
              draw={false}
            />
          </View>
        )}
        <View style={styles.entryHead}>
          <View style={styles.entryTitle}>
            <Mono color={c.inkFaint}>{meta.toUpperCase()}</Mono>
            <Text style={[styles.dogName, { color: c.ink }]} numberOfLines={1}>
              {item.dogName}
            </Text>
            {!!item.breed && (
              <Text style={[styles.breed, { color: c.inkMuted }]}>
                {item.breed}
              </Text>
            )}
          </View>
          <View style={styles.stampWrap}>
            <Stamp label={status.label} color={status.tone(c)} />
          </View>
        </View>
        {!!item.description && (
          <Text
            style={[styles.description, { color: c.inkMuted }]}
            numberOfLines={2}
          >
            {item.description}
          </Text>
        )}
        {!!item.location && (
          <View style={styles.locationRow}>
            <MaterialCommunityIcons
              name="map-marker-outline"
              size={16}
              color={c.inkFaint}
            />
            <Text
              style={[styles.location, { color: c.inkMuted }]}
              numberOfLines={1}
            >
              {item.location}
            </Text>
          </View>
        )}
      </Pressable>
      {children}
    </View>
  );
}

type FilterValue = "all" | "lost" | "found" | "sighting";
type DateFilter = "today" | "week" | "month";

const DATE_CUTOFFS: Record<DateFilter, number> = {
  today: 86400000,
  week: 604800000,
  month: 2592000000,
};

const FILTERS: { value: FilterValue; label: string }[] = [
  { value: "all", label: "Activos" },
  { value: "lost", label: "Perdidos" },
  { value: "sighting", label: "Avistados" },
  { value: "found", label: "Encontrados" },
];

const PAGE_SIZE = 20;

function timeAgo(dateStr: string): string {
  const ts = new Date(dateStr).getTime();
  if (isNaN(ts)) return "";
  const diff = Date.now() - ts;
  const hours = Math.floor(diff / 3600000);
  if (hours < 1) return "Hace un momento";
  if (hours < 24) return `Hace ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Hace 1 día";
  return `Hace ${days} días`;
}

const statusParam = (f: FilterValue): PublicStatusParam =>
  f === "found" ? "resolved" : "active";

const sightingStatusParam = (f: FilterValue): PublicSightingStatusParam =>
  f === "found" ? "found" : "active";

function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export default function FeedScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const locale = usePreferencesStore((s) => s.locale);
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const listRef = useRef<FlatList>(null);
  const { c } = useAppTheme();

  const [activeFilter, setActiveFilter] = useState<FilterValue>("all");
  const [showFilters, setShowFilters] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [distanceFilter, setDistanceFilter] = useState<number | null>(null);
  const [dateFilter, setDateFilter] = useState<DateFilter | null>(null);
  const [breedFilters, setBreedFilters] = useState<string[]>([]);
  const [colorFilters, setColorFilters] = useState<string[]>([]);
  const [showSheet, setShowSheet] = useState(false);
  const [searchLocation, setSearchLocation] = useState<SelectedLocation | null>(
    null,
  );
  const [userCoords, setUserCoords] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== "granted") return;
        const loc = await Location.getLastKnownPositionAsync({});
        if (loc) {
          setUserCoords({
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
          });
        }
      } catch {}
    })();
  }, []);

  const debouncedSearch = useDebouncedValue(searchQuery, 350);

  const sinceIso = useMemo(() => {
    if (!dateFilter) return undefined;
    return new Date(Date.now() - DATE_CUTOFFS[dateFilter]).toISOString();
  }, [dateFilter]);

  const activeCenter = searchLocation ?? userCoords;
  const effectiveDistance = distanceFilter ?? (searchLocation ? 50 : null);
  const canFilterByDistance = !!activeCenter && effectiveDistance != null;

  const activeExtraCount =
    (distanceFilter != null ? 1 : 0) +
    (dateFilter != null ? 1 : 0) +
    (breedFilters.length > 0 ? 1 : 0) +
    (colorFilters.length > 0 ? 1 : 0) +
    (searchLocation ? 1 : 0);

  const filterKey = useMemo(
    () => ({
      status: statusParam(activeFilter),
      search: debouncedSearch.trim() || undefined,
      maxKm: canFilterByDistance ? (effectiveDistance ?? undefined) : undefined,
      lat: canFilterByDistance ? activeCenter?.latitude : undefined,
      lng: canFilterByDistance ? activeCenter?.longitude : undefined,
      since: sinceIso,
      breedIds: breedFilters.length ? breedFilters : undefined,
      colorIds: colorFilters.length ? colorFilters : undefined,
    }),
    [
      activeFilter,
      debouncedSearch,
      distanceFilter,
      activeCenter?.latitude,
      activeCenter?.longitude,
      sinceIso,
      breedFilters,
      colorFilters,
      canFilterByDistance,
      searchLocation,
    ],
  );

  const {
    data,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
    refetch,
    isRefetching,
  } = useInfiniteQuery({
    enabled: activeFilter !== "sighting",
    queryKey: [...queryKeys.lostReportsPublic, filterKey],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      lostReportsApi.listPublic({
        ...filterKey,
        skip: pageParam,
        take: PAGE_SIZE,
      }),
    getNextPageParam: (last) => last.nextCursor,
  });

  const sightingsFilterKey = useMemo(
    () => ({
      maxKm: canFilterByDistance ? (effectiveDistance ?? undefined) : undefined,
      lat: canFilterByDistance ? activeCenter?.latitude : undefined,
      lng: canFilterByDistance ? activeCenter?.longitude : undefined,
      since: sinceIso,
      status: sightingStatusParam(activeFilter),
    }),
    [
      canFilterByDistance,
      effectiveDistance,
      activeCenter?.latitude,
      activeCenter?.longitude,
      sinceIso,
      activeFilter,
    ],
  );

  const { data: sightingsPage } = useQuery({
    enabled: activeFilter !== "lost",
    queryKey: [...queryKeys.sightingsPublic, sightingsFilterKey],
    queryFn: () => sightingsApi.listPublic({ ...sightingsFilterKey, take: 50 }),
  });

  const reports = useMemo(() => {
    const lrItems =
      activeFilter === "sighting"
        ? []
        : (data?.pages.flatMap((p) => p.items) ?? []);
    const lr = lrItems.map((r) =>
      mapApiLostReportToCommunityReport(r, locale, activeCenter),
    );

    const allSightings =
      activeFilter === "lost"
        ? []
        : (sightingsPage?.items ?? []).map((s) =>
            mapSightingToCommunityReport(s, locale, activeCenter),
          );

    if (!allSightings.length) return lr;

    return [...lr, ...allSightings].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [data, sightingsPage, locale, activeCenter, activeFilter]);

  const { data: breeds = [] } = useQuery({
    queryKey: queryKeys.breeds(),
    queryFn: () => breedsApi.list(),
    staleTime: 1000 * 60 * 10,
  });

  const { data: colorOptions = [] } = useQuery({
    queryKey: queryKeys.colors(),
    queryFn: () => colorsApi.list(),
    staleTime: 1000 * 60 * 10,
  });

  const clearAllFilters = () => {
    setDistanceFilter(null);
    setDateFilter(null);
    setBreedFilters([]);
    setColorFilters([]);
    setSearchLocation(null);
  };

  const breedOptions = useMemo<SelectOption[]>(
    () => breeds.map((b) => ({ id: b.id, label: b.name })),
    [breeds],
  );

  const colorOptionItems = useMemo<SelectOption[]>(
    () =>
      colorOptions.map((option) => ({
        id: option.id,
        label: option.name,
        hint: option.hex ?? undefined,
      })),
    [colorOptions],
  );

  const scope = canFilterByDistance
    ? `Dentro de ${effectiveDistance} km de ${searchLocation ? searchLocation.name.split(",")[0].trim() : "ti"}`
    : "Comunidad completa";

  const confirmSighting = (
    item: CommunityReport,
    action: "found" | "close",
  ) => {
    const found = action === "found";
    Alert.alert(
      found ? "Marcar como encontrado" : "Cerrar reporte",
      found
        ? "¿El perro fue reunido con su dueño?"
        : "El reporte dejará de mostrarse en la comunidad.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: found ? "Sí, encontrado" : "Cerrar",
          style: found ? "default" : "destructive",
          onPress: async () => {
            try {
              const realId = item.id.replace("sighting-", "");
              if (found) await sightingsApi.markFound(realId);
              else await sightingsApi.close(realId);
              qc.invalidateQueries({ queryKey: queryKeys.sightingsPublic });
            } catch {
              Alert.alert(
                "Error",
                found ? "No se pudo actualizar" : "No se pudo cerrar",
              );
            }
          },
        },
      ],
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: c.paper }]}>
      <View style={[styles.stickyHeader, { paddingTop: insets.top + 18 }]}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Mono color={c.inkFaint}>COMUNIDAD</Mono>
            <Text style={[styles.title, { color: c.ink }]}>
              De vuelta a <Text style={styles.titleItalic}>casa</Text>
            </Text>
          </View>
          <CircleButton
            icon={showFilters ? "filter-variant-remove" : "filter-variant"}
            label={
              showFilters ? "Ocultar y limpiar filtros" : "Mostrar filtros"
            }
            tone="line"
            onPress={() => {
              setShowFilters((v) => !v);
              if (showFilters) {
                setActiveFilter("all");
                setSearchQuery("");
                clearAllFilters();
              }
            }}
          />
        </View>

        {showFilters && (
          <View style={styles.searchRow}>
            <View
              style={[
                styles.searchBar,
                { borderColor: c.rule, backgroundColor: c.paperRaised },
              ]}
            >
              <MaterialCommunityIcons
                name="magnify"
                size={20}
                color={c.inkFaint}
              />
              <TextInput
                style={[styles.searchInput, { color: c.ink }]}
                placeholder="Buscar por nombre, descripción..."
                placeholderTextColor={c.inkFaint}
                accessibilityLabel="Buscar reportes"
                value={searchQuery}
                onChangeText={setSearchQuery}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Borrar búsqueda"
                  hitSlop={10}
                  onPress={() => setSearchQuery("")}
                >
                  <MaterialCommunityIcons
                    name="close-circle"
                    size={18}
                    color={c.inkFaint}
                  />
                </Pressable>
              )}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                activeExtraCount > 0
                  ? `Filtros, ${activeExtraCount} activos`
                  : "Filtros"
              }
              onPress={() => setShowSheet(true)}
              style={[
                styles.filtrosBtn,
                {
                  backgroundColor:
                    activeExtraCount > 0 ? c.action : "transparent",
                  borderColor: activeExtraCount > 0 ? c.action : c.rule,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="tune-variant"
                size={20}
                color={activeExtraCount > 0 ? c.onAction : c.ink}
              />
              {activeExtraCount > 0 && (
                <View
                  style={[styles.filtrosBadge, { backgroundColor: c.trufa }]}
                >
                  <Text style={[styles.filtrosBadgeText, { color: c.onTrufa }]}>
                    {activeExtraCount}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        )}

        {showFilters && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filtersRow}
            style={styles.filtersScroll}
          >
            {FILTERS.map((f) => (
              <Chip
                key={f.value}
                label={f.label}
                active={activeFilter === f.value}
                onPress={() => setActiveFilter(f.value)}
              />
            ))}
          </ScrollView>
        )}
      </View>

      <Modal
        visible={showSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSheet(false)}
      >
        <Pressable
          style={styles.sheetOverlay}
          onPress={() => setShowSheet(false)}
        >
          <Pressable
            style={[
              styles.sheetContent,
              { backgroundColor: c.paper, paddingBottom: insets.bottom + 16 },
            ]}
            onPress={() => {}}
          >
            <View style={[styles.sheetHandle, { backgroundColor: c.rule }]} />
            <Text style={[styles.sheetTitle, { color: c.ink }]}>Filtros</Text>

            <ScrollView
              showsVerticalScrollIndicator={false}
              style={styles.sheetScroll}
            >
              <LocationSearchField
                label="Ubicación"
                value={searchLocation}
                onChange={setSearchLocation}
                placeholder="Centrar búsqueda en una dirección"
                searchPlaceholder="Ej: Santiago, Madrid..."
              />

              <Mono color={c.inkFaint} style={styles.sheetLabel}>
                DISTANCIA
              </Mono>
              {!activeCenter && (
                <Text style={[styles.sheetHint, { color: c.inkMuted }]}>
                  Activa la ubicación o busca una dirección para usar este
                  filtro
                </Text>
              )}
              <View style={styles.sheetChipsWrap}>
                {([1, 5, 10, 25] as const).map((km) => (
                  <Chip
                    key={`d-${km}`}
                    label={`< ${km} km`}
                    active={distanceFilter === km}
                    disabled={!activeCenter}
                    onPress={() =>
                      setDistanceFilter(distanceFilter === km ? null : km)
                    }
                  />
                ))}
              </View>

              <Mono color={c.inkFaint} style={styles.sheetLabel}>
                FECHA
              </Mono>
              <View style={styles.sheetChipsWrap}>
                {(
                  [
                    { value: "today", label: "Hoy" },
                    { value: "week", label: "Semana" },
                    { value: "month", label: "Mes" },
                  ] as { value: DateFilter; label: string }[]
                ).map((d) => (
                  <Chip
                    key={`t-${d.value}`}
                    label={d.label}
                    active={dateFilter === d.value}
                    onPress={() =>
                      setDateFilter(dateFilter === d.value ? null : d.value)
                    }
                  />
                ))}
              </View>

              <View style={styles.sheetField}>
                <MultiSelectField
                  label="Raza"
                  placeholder="Todas las razas"
                  searchPlaceholder="Buscar raza..."
                  values={breedFilters}
                  options={breedOptions}
                  onChange={setBreedFilters}
                />
              </View>

              <View style={styles.sheetField}>
                <MultiSelectField
                  label="Color"
                  placeholder="Todos los colores"
                  searchPlaceholder="Buscar color..."
                  values={colorFilters}
                  options={colorOptionItems}
                  onChange={setColorFilters}
                  renderOptionLeading={(opt) =>
                    opt.hint ? (
                      <View
                        style={[
                          styles.colorDot,
                          { backgroundColor: opt.hint, borderColor: c.rule },
                        ]}
                      />
                    ) : null
                  }
                />
              </View>
            </ScrollView>

            <View style={styles.sheetActions}>
              {activeExtraCount > 0 && (
                <Button
                  label="Limpiar"
                  variant="outline"
                  onPress={clearAllFilters}
                />
              )}
              <Button
                label="Aplicar filtros"
                onPress={() => setShowSheet(false)}
                style={styles.flex}
              />
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <FlatList
        ref={listRef}
        data={reports}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <View style={[styles.summary, { borderColor: c.rule }]}>
            <Text style={[styles.summaryCount, { color: c.ink }]}>
              {String(reports.length).padStart(2, "0")}
            </Text>
            <View style={styles.flex}>
              <Mono color={c.inkMuted}>
                {reports.length === 1 ? "REPORTE" : "REPORTES"}
              </Mono>
              <Text
                style={[styles.summaryScope, { color: c.inkMuted }]}
                numberOfLines={1}
              >
                {scope}
              </Text>
            </View>
          </View>
        }
        renderItem={({ item }) => {
          const isMine = !!item.reporterId && item.reporterId === user?.id;
          const isSighting = item.id.startsWith("sighting-");
          const isActiveSighting =
            isMine && isSighting && item.reportType === "sighting";
          return (
            <ReportEntry
              item={item}
              onPress={
                !isSighting
                  ? () =>
                      router.push({
                        pathname: "/report/[id]",
                        params: { id: item.id },
                      })
                  : undefined
              }
            >
              {isActiveSighting && (
                <View style={styles.sightingActions}>
                  <Button
                    label="Encontrado"
                    icon="check-circle-outline"
                    variant="outline"
                    style={styles.flex}
                    onPress={() => confirmSighting(item, "found")}
                  />
                  <Button
                    label="Cerrar"
                    icon="close-circle-outline"
                    variant="danger"
                    style={styles.flex}
                    onPress={() => confirmSighting(item, "close")}
                  />
                </View>
              )}
            </ReportEntry>
          );
        }}
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        refreshing={isRefetching}
        onRefresh={refetch}
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.centerFeedback}>
              <ActivityIndicator color={c.trufa} />
            </View>
          ) : (
            <EmptyNote
              icon="map-marker-off-outline"
              message="No hay reportes en esta categoría"
            />
          )
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <View style={styles.centerFeedback}>
              <ActivityIndicator color={c.trufa} />
            </View>
          ) : (
            <View style={styles.footerSpace} />
          )
        }
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  stickyHeader: { paddingHorizontal: 20, zIndex: 10 },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 16,
  },
  headerLeft: { flex: 1 },
  title: {
    fontFamily: fonts.displayMedium,
    fontSize: 34,
    lineHeight: 38,
    marginTop: 4,
  },
  titleItalic: { fontFamily: fonts.displayItalic },
  searchRow: { flexDirection: "row", gap: 10 },
  searchBar: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    paddingVertical: 0,
  },
  filtrosBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  filtrosBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  filtrosBadgeText: { fontFamily: fonts.monoMedium, fontSize: 11 },
  filtersScroll: { marginHorizontal: -20, marginTop: 12, flexGrow: 0 },
  filtersRow: { paddingHorizontal: 20, gap: 8, paddingBottom: 12 },
  content: { paddingHorizontal: 20, paddingBottom: 16 },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  summaryCount: { fontFamily: fonts.mono, fontSize: 34, lineHeight: 38 },
  summaryScope: { fontFamily: fonts.body, fontSize: 14, marginTop: 2 },
  entry: { paddingVertical: 20, borderBottomWidth: 1 },
  photo: { width: "100%", height: 220, borderRadius: 22 },
  photoFallback: { alignItems: "center", justifyContent: "center" },
  entryHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginTop: 16,
  },
  entryTitle: { flex: 1, minWidth: 0 },
  dogName: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 32,
    marginTop: 4,
  },
  breed: { fontFamily: fonts.bodyMedium, fontSize: 15, marginTop: 1 },
  stampWrap: { marginTop: 16 },
  description: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
  },
  location: { flex: 1, fontFamily: fonts.body, fontSize: 14 },
  sightingActions: { flexDirection: "row", gap: 10, marginTop: 16 },
  centerFeedback: { paddingVertical: 40, alignItems: "center" },
  footerSpace: { height: 24 },
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(23,18,14,0.5)",
    justifyContent: "flex-end",
  },
  sheetContent: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: "86%",
  },
  sheetHandle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2 },
  sheetTitle: {
    fontFamily: fonts.displayMedium,
    fontSize: 28,
    lineHeight: 32,
    marginTop: 16,
    marginBottom: 12,
  },
  sheetScroll: { flexGrow: 0 },
  sheetLabel: { marginTop: 22, marginBottom: 10 },
  sheetHint: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  sheetChipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  sheetField: { marginTop: 18 },
  colorDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 1 },
  sheetActions: { flexDirection: "row", gap: 10, marginTop: 18 },
});
