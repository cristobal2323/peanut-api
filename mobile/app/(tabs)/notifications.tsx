import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { fonts, useAppTheme, type Palette } from "../../src/theme";
import { notificationsApi } from "../../src/api/notifications";
import { queryKeys } from "../../src/lib/queryClient";
import { AppNotification, NotificationKind } from "../../src/types";
import {
  Chip,
  EmptyNote,
  Mono,
  type IconName,
} from "../../src/components/passport";

type Filter = "all" | "unread";
const PAGE_SIZE = 20;

const META: Record<
  NotificationKind,
  { icon: IconName; label: string; tone: (c: Palette) => string }
> = {
  match: {
    icon: "heart-pulse",
    label: "Coincidencia",
    tone: (c) => c.trufaDeep,
  },
  sighting: {
    icon: "map-marker-outline",
    label: "Avistamiento",
    tone: (c) => c.lost,
  },
  system: {
    icon: "information-outline",
    label: "Sistema",
    tone: (c) => c.found,
  },
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Ahora";
  if (mins < 60) return `Hace ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Hace ${hours}h`;
  const days = Math.floor(hours / 24);
  return `Hace ${days}d`;
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>("all");
  const { c } = useAppTheme();

  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading } =
    useInfiniteQuery({
      queryKey: [...queryKeys.notifications, "paginated"],
      initialPageParam: 0,
      queryFn: ({ pageParam }) =>
        notificationsApi.listPaginated({ skip: pageParam, take: PAGE_SIZE }),
      getNextPageParam: (last) => last.nextCursor,
    });

  const allNotifications = useMemo(
    () => data?.pages.flatMap((p) => p.items) ?? [],
    [data],
  );

  const unread = useMemo(
    () => allNotifications.filter((n) => !n.read).length,
    [allNotifications],
  );

  const filtered = useMemo(() => {
    if (filter === "unread") return allNotifications.filter((n) => !n.read);
    return allNotifications;
  }, [allNotifications, filter]);

  const markOne = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead([id]),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });

  const markAll = useMutation({
    mutationFn: notificationsApi.markAllRead,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });

  const handlePress = (item: AppNotification) => {
    if (!item.read) {
      markOne.mutate(item.id);
    }

    const lostReportId = item.data?.lostReportId;
    if (
      (item.type === "sighting" ||
        item.data?.type === "NEW_SIGHTING" ||
        item.data?.type === "LOST_REPORT_UPDATED" ||
        item.data?.type === "NEARBY_LOST_REPORT") &&
      lostReportId
    ) {
      router.push({
        pathname: "/report/[id]",
        params: { id: lostReportId },
      });
    }
  };

  const loadMore = () => {
    if (hasNextPage && !isFetchingNextPage) fetchNextPage();
  };

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: c.paper, paddingTop: insets.top + 18 },
      ]}
    >
      <View style={styles.header}>
        <Mono color={c.inkFaint}>ALERTAS</Mono>
        <Text style={[styles.title, { color: c.ink }]}>
          {unread > 0 ? (
            <>
              {unread} sin <Text style={styles.titleItalic}>leer</Text>
            </>
          ) : (
            <>
              Estás al <Text style={styles.titleItalic}>día</Text>
            </>
          )}
        </Text>
      </View>

      <View style={styles.filterRow}>
        <Chip
          label="Todas"
          active={filter === "all"}
          onPress={() => setFilter("all")}
        />
        <Chip
          label={`No leídas${unread > 0 ? ` (${unread})` : ""}`}
          active={filter === "unread"}
          onPress={() => setFilter("unread")}
        />
        {unread > 0 && (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            style={({ pressed }) => [
              styles.markAllBtn,
              { opacity: pressed ? 0.6 : 1 },
            ]}
            onPress={() => markAll.mutate()}
          >
            <MaterialCommunityIcons
              name="check-all"
              size={16}
              color={c.trufaDeep}
            />
            <Text style={[styles.markAllText, { color: c.trufaDeep }]}>
              Marcar todas
            </Text>
          </Pressable>
        )}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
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
              icon="bell-off-outline"
              message={
                filter === "unread"
                  ? "No tienes alertas sin leer"
                  : "Sin alertas nuevas"
              }
            />
          )
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <View style={styles.center}>
              <ActivityIndicator color={c.trufa} />
            </View>
          ) : (
            <View style={styles.footerSpace} />
          )
        }
        renderItem={({ item }) => {
          const meta = META[item.type];
          const tone = meta.tone(c);
          const hasNavigation =
            item.data?.lostReportId &&
            (item.type === "sighting" ||
              item.data?.type === "NEW_SIGHTING" ||
              item.data?.type === "LOST_REPORT_UPDATED" ||
              item.data?.type === "NEARBY_LOST_REPORT");

          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.read ? "" : "Sin leer. "}${meta.label}. ${item.title}. ${item.message}`}
              style={({ pressed }) => [
                styles.row,
                { borderColor: c.rule, opacity: pressed ? 0.6 : 1 },
              ]}
              onPress={() => handlePress(item)}
            >
              <View style={styles.rail}>
                <View
                  style={[
                    styles.dot,
                    {
                      borderColor: tone,
                      backgroundColor: item.read ? "transparent" : tone,
                    },
                  ]}
                />
              </View>
              <View style={styles.rowBody}>
                <View style={styles.rowMeta}>
                  <MaterialCommunityIcons
                    name={meta.icon}
                    size={14}
                    color={tone}
                  />
                  <Mono color={tone} style={styles.rowKind}>
                    {meta.label.toUpperCase()}
                  </Mono>
                  <Mono color={c.inkFaint}>
                    {timeAgo(item.createdAt).toUpperCase()}
                  </Mono>
                </View>
                <Text
                  style={[
                    styles.rowTitle,
                    {
                      color: c.ink,
                      fontFamily: item.read ? fonts.bodyMedium : fonts.heading,
                    },
                  ]}
                >
                  {item.title}
                </Text>
                <Text style={[styles.rowMessage, { color: c.inkMuted }]}>
                  {item.message}
                </Text>
                {hasNavigation && (
                  <View style={styles.rowAction}>
                    <Text
                      style={[styles.rowActionText, { color: c.trufaDeep }]}
                    >
                      Ver reporte
                    </Text>
                    <MaterialCommunityIcons
                      name="arrow-right"
                      size={15}
                      color={c.trufaDeep}
                    />
                  </View>
                )}
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 20, paddingBottom: 16 },
  title: {
    fontFamily: fonts.displayMedium,
    fontSize: 34,
    lineHeight: 38,
    marginTop: 4,
  },
  titleItalic: { fontFamily: fonts.displayItalic },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  markAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginLeft: "auto",
  },
  markAllText: { fontFamily: fonts.bodySemiBold, fontSize: 13 },
  list: { paddingHorizontal: 20 },
  center: { paddingVertical: 40, alignItems: "center" },
  footerSpace: { height: 24 },
  row: {
    flexDirection: "row",
    gap: 14,
    paddingVertical: 18,
    borderTopWidth: 1,
  },
  rail: { width: 12, alignItems: "center", paddingTop: 3 },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  rowBody: { flex: 1 },
  rowMeta: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowKind: { flex: 1 },
  rowTitle: { fontSize: 17, lineHeight: 23, marginTop: 6 },
  rowMessage: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 3,
  },
  rowAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 10,
  },
  rowActionText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
});
