import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import { fonts, useAppTheme, type Palette } from "../src/theme";
import {
  lostReportsApi,
  LostReportApi,
  LostReportStatusApi,
} from "../src/api/lostReports";
import {
  sightingsApi,
  SightingApi,
  SightingStatusApi,
} from "../src/api/sightings";
import { queryKeys } from "../src/lib/queryClient";
import { usePreferencesStore } from "../src/store/preferences";
import { haptics } from "../src/lib/haptics";
import {
  Chip,
  EmptyNote,
  Mono,
  NosePrint,
  Stamp,
  TopBar,
  seedFromId,
  type IconName,
} from "../src/components/passport";

type Tab = "all" | "lost" | "sightings";

const TABS: { value: Tab; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "lost", label: "Mis perdidos" },
  { value: "sightings", label: "Mis avistamientos" },
];

const PAGE_SIZE = 20;

type UnifiedReport = {
  id: string;
  kind: "lost-report" | "sighting";
  name: string;
  photo: string;
  location: string;
  status: string;
  statusLabel: string;
  /** Palette key, resolved with the active theme when rendering. */
  statusTone: keyof Palette;
  createdAt: string;
  canMarkFound: boolean;
  canClose: boolean;
  rawId: string;
};

function mapLostReport(r: LostReportApi, locale: string): UnifiedReport {
  const dog = r.dog;
  const breedName =
    locale === "es"
      ? ((dog?.breed as any)?.nameEs ?? (dog?.breed as any)?.name)
      : (dog?.breed as any)?.name;
  const loc = r.lastSeenLocation;
  const statusMap: Record<
    LostReportStatusApi,
    { label: string; tone: keyof Palette }
  > = {
    ACTIVE: { label: "Perdido", tone: "lost" },
    RESOLVED: { label: "Encontrado", tone: "found" },
    CANCELLED: { label: "Cancelado", tone: "inkMuted" },
  };
  const st = statusMap[r.status];
  return {
    id: `lr-${r.id}`,
    kind: "lost-report",
    name: dog?.name ?? "Perro",
    photo: dog?.photoUrl ?? "",
    location:
      loc?.addressText ??
      (loc ? `${loc.latitude.toFixed(3)}, ${loc.longitude.toFixed(3)}` : ""),
    status: r.status,
    statusLabel: st.label,
    statusTone: st.tone,
    createdAt: r.createdAt,
    canMarkFound: r.status === "ACTIVE",
    canClose: false,
    rawId: r.id,
  };
}

function mapSighting(s: SightingApi, locale: string): UnifiedReport {
  const loc = s.location;
  const dogName =
    s.dog?.name ?? (locale === "es" ? "Perro encontrado" : "Found dog");
  const statusMap: Record<
    SightingStatusApi,
    { label: string; tone: keyof Palette }
  > = {
    ACTIVE: { label: "Activo", tone: "trufaDeep" },
    FOUND: { label: "Encontrado", tone: "found" },
    CLOSED: { label: "Cerrado", tone: "inkMuted" },
  };
  const st = statusMap[s.status];
  return {
    id: `sg-${s.id}`,
    kind: "sighting",
    name: dogName,
    photo: s.image?.url ?? "",
    location:
      loc?.addressText ??
      (loc ? `${loc.latitude.toFixed(3)}, ${loc.longitude.toFixed(3)}` : ""),
    status: s.status,
    statusLabel: st.label,
    statusTone: st.tone,
    createdAt: s.createdAt,
    canMarkFound: s.status === "ACTIVE",
    canClose: s.status === "ACTIVE",
    rawId: s.id,
  };
}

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

export default function MyReportsScreen() {
  const qc = useQueryClient();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const locale = usePreferencesStore((s) => s.locale);
  const [tab, setTab] = useState<Tab>("all");

  const showLR = tab !== "sightings";
  const showSG = tab !== "lost";

  const {
    data: lrData,
    fetchNextPage: fetchNextLR,
    hasNextPage: hasMoreLR,
    isFetchingNextPage: fetchingLR,
    isLoading: loadingLR,
  } = useInfiniteQuery({
    queryKey: [...queryKeys.lostReportsMine, "myReports"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      lostReportsApi.listMine({ skip: pageParam, take: PAGE_SIZE }),
    getNextPageParam: (last) => last.nextCursor,
    enabled: showLR,
  });

  const {
    data: sgData,
    fetchNextPage: fetchNextSG,
    hasNextPage: hasMoreSG,
    isFetchingNextPage: fetchingSG,
    isLoading: loadingSG,
  } = useInfiniteQuery({
    queryKey: ["sightings", "mine", "myReports"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      sightingsApi.listMine({ skip: pageParam, take: PAGE_SIZE }),
    getNextPageParam: (last) => last.nextCursor,
    enabled: showSG,
  });

  const reports = useMemo(() => {
    const lr = showLR
      ? (lrData?.pages.flatMap((p) => p.items) ?? []).map((r) =>
          mapLostReport(r, locale),
        )
      : [];
    const sg = showSG
      ? (sgData?.pages.flatMap((p) => p.items) ?? []).map((s) =>
          mapSighting(s, locale),
        )
      : [];
    return [...lr, ...sg].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [lrData, sgData, locale, showLR, showSG]);

  const isLoading = (showLR && loadingLR) || (showSG && loadingSG);
  const isFetchingMore = fetchingLR || fetchingSG;

  const loadMore = () => {
    if (hasMoreLR && showLR && !fetchingLR) fetchNextLR();
    if (hasMoreSG && showSG && !fetchingSG) fetchNextSG();
  };

  const handleMarkFound = async (item: UnifiedReport) => {
    const title =
      item.kind === "lost-report"
        ? "Marcar como encontrado"
        : "Marcar como encontrado";
    const body =
      item.kind === "lost-report"
        ? "¿Tu perro fue reunido contigo?"
        : "¿El perro fue reunido con su dueño?";

    Alert.alert(title, body, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Sí, encontrado",
        onPress: async () => {
          try {
            if (item.kind === "lost-report") {
              await lostReportsApi.resolve(item.rawId);
              qc.invalidateQueries({ queryKey: queryKeys.lostReportsMine });
              qc.invalidateQueries({ queryKey: queryKeys.lostReportsPublic });
              qc.invalidateQueries({ queryKey: queryKeys.dogs });
            } else {
              await sightingsApi.markFound(item.rawId);
              qc.invalidateQueries({ queryKey: ["sightings", "mine"] });
              qc.invalidateQueries({ queryKey: queryKeys.sightingsPublic });
            }
          } catch {
            Alert.alert("Error", "No se pudo actualizar el reporte");
          }
        },
      },
    ]);
  };

  const handleClose = async (item: UnifiedReport) => {
    Alert.alert(
      "Cerrar reporte",
      "El reporte dejará de mostrarse en la comunidad.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Cerrar",
          style: "destructive",
          onPress: async () => {
            try {
              await sightingsApi.close(item.rawId);
              qc.invalidateQueries({ queryKey: ["sightings", "mine"] });
              qc.invalidateQueries({ queryKey: queryKeys.sightingsPublic });
            } catch {
              Alert.alert("Error", "No se pudo cerrar el reporte");
            }
          },
        },
      ],
    );
  };

  const back = () => {
    if (router.canGoBack()) router.back();
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.paper }]}>
      <TopBar onBack={back} />

      <View style={styles.header}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: c.ink }]}
        >
          Mis <Text style={styles.titleItalic}>reportes</Text>
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabsRow}
      >
        {TABS.map((t) => (
          <Chip
            key={t.value}
            label={t.label}
            active={tab === t.value}
            onPress={() => setTab(t.value)}
          />
        ))}
      </ScrollView>

      <FlatList
        data={reports}
        keyExtractor={(r) => r.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          isLoading ? (
            <View style={styles.center}>
              <ActivityIndicator color={c.trufa} />
            </View>
          ) : (
            <EmptyNote
              icon="clipboard-text-outline"
              message="No tienes reportes aún"
            />
          )
        }
        ListFooterComponent={
          isFetchingMore ? (
            <View style={styles.center}>
              <ActivityIndicator color={c.trufa} />
            </View>
          ) : (
            <View style={{ height: insets.bottom + 40 }} />
          )
        }
        renderItem={({ item, index }) => (
          <Animated.View
            entering={
              reduced
                ? undefined
                : FadeInDown.delay(Math.min(index, 6) * 50).duration(260)
            }
            style={[styles.row, { borderColor: c.rule }]}
          >
            <View style={styles.rowTop}>
              {item.photo ? (
                <Image
                  source={{ uri: item.photo }}
                  style={[styles.photo, { backgroundColor: c.paperSunk }]}
                />
              ) : (
                <View
                  style={[
                    styles.photo,
                    styles.photoFallback,
                    { backgroundColor: c.paperSunk },
                  ]}
                >
                  {item.kind === "sighting" ? (
                    <MaterialCommunityIcons
                      name="eye-outline"
                      size={24}
                      color={c.inkFaint}
                    />
                  ) : (
                    <NosePrint
                      seed={seedFromId(item.rawId)}
                      size={52}
                      color={c.inkFaint}
                      draw={false}
                    />
                  )}
                </View>
              )}
              <View style={styles.rowInfo}>
                <Mono color={c.inkFaint}>
                  {timeAgo(item.createdAt).toUpperCase()}
                </Mono>
                <Text
                  style={[styles.rowName, { color: c.ink }]}
                  numberOfLines={1}
                >
                  {item.name}
                </Text>
                {item.location ? (
                  <View style={styles.metaRow}>
                    <MaterialCommunityIcons
                      name="map-marker-outline"
                      size={14}
                      color={c.inkMuted}
                    />
                    <Text
                      style={[styles.metaText, { color: c.inkMuted }]}
                      numberOfLines={1}
                    >
                      {item.location}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.stampWrap}>
                <Stamp
                  label={item.statusLabel}
                  color={c[item.statusTone]}
                  delay={0}
                />
              </View>
            </View>

            {(item.canMarkFound || item.canClose) && (
              <View style={styles.actions}>
                {item.canMarkFound && (
                  <RowAction
                    icon="check-circle-outline"
                    label="Encontrado"
                    accessibilityLabel={`Marcar ${item.name} como encontrado`}
                    color={c.found}
                    onPress={() => handleMarkFound(item)}
                  />
                )}
                {item.canClose && (
                  <RowAction
                    icon="close-circle-outline"
                    label="Cerrar"
                    accessibilityLabel={`Cerrar reporte de ${item.name}`}
                    color={c.lost}
                    onPress={() => handleClose(item)}
                  />
                )}
              </View>
            )}
          </Animated.View>
        )}
      />
    </View>
  );
}

/** Compact outlined action inside a report row (44pt tall). */
const RowAction = ({
  icon,
  label,
  accessibilityLabel,
  color,
  onPress,
}: {
  icon: IconName;
  label: string;
  accessibilityLabel: string;
  color: string;
  onPress: () => void;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    onPress={() => {
      haptics.tap();
      onPress();
    }}
    style={({ pressed }) => [
      styles.action,
      { borderColor: color, opacity: pressed ? 0.6 : 1 },
    ]}
  >
    <MaterialCommunityIcons name={icon} size={18} color={color} />
    <Text style={[styles.actionText, { color }]}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
  title: { fontFamily: fonts.display, fontSize: 40, lineHeight: 46 },
  titleItalic: { fontFamily: fonts.displayItalic },
  tabsScroll: { flexGrow: 0, flexShrink: 0 },
  tabsRow: { gap: 8, paddingHorizontal: 20, paddingBottom: 12 },
  list: { paddingHorizontal: 20 },
  center: { paddingVertical: 40, alignItems: "center" },
  row: { paddingVertical: 18, borderTopWidth: 1 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  photo: { width: 64, height: 64, borderRadius: 18 },
  photoFallback: { alignItems: "center", justifyContent: "center" },
  rowInfo: { flex: 1 },
  rowName: { fontFamily: fonts.heading, fontSize: 18, marginTop: 4 },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 3,
  },
  metaText: { flex: 1, fontFamily: fonts.body, fontSize: 14 },
  stampWrap: { alignSelf: "flex-start", paddingTop: 2 },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    marginTop: 14,
  },
  action: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  actionText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
});
