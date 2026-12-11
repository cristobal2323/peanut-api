import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import { fonts, useAppTheme, type Palette } from "../../src/theme";
import { useAuthStore } from "../../src/store/auth";
import { useDogsStore } from "../../src/store/dogs";
import { dogsApi, mapApiDogToDog } from "../../src/api/dogs";
import { lostReportsApi } from "../../src/api/lostReports";
import { notificationsApi } from "../../src/api/notifications";
import { queryKeys } from "../../src/lib/queryClient";
import type { NotificationKind } from "../../src/types";
import { usePreferencesStore } from "../../src/store/preferences";
import { useTranslation } from "../../src/i18n";
import {
  NosePrint,
  PassportDeck,
  Radar,
  type PassportDog,
  type PassportLabels,
} from "../../src/components/passport";

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "Ahora";
  if (mins < 60) return `Hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Hace ${hours} h`;
  const days = Math.floor(hours / 24);
  return `Hace ${days} d`;
}

const PASSPORT_LABELS: PassportLabels = {
  document: "Pasaporte canino",
  lost: "Perdido",
  safe: "Seguro",
  id: "ID",
  since: "Desde",
  open: (name, status) => `Pasaporte de ${name}, ${status}. Toca para abrir.`,
};

const ActionRow = ({
  icon,
  iconColor,
  title,
  subtitle,
  href,
  c,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  iconColor: string;
  title: string;
  subtitle: string;
  href: string;
  c: Palette;
}) => {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push(href as any)}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      style={({ pressed }) =>
        StyleSheet.flatten([
          styles.row,
          { borderColor: c.rule, opacity: pressed ? 0.6 : 1 },
        ])
      }
    >
      <MaterialCommunityIcons name={icon} size={24} color={iconColor} />
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: c.ink }]}>{title}</Text>
        <Text style={[styles.mono, { color: c.inkFaint }]}>
          {subtitle.toUpperCase()}
        </Text>
      </View>
      <MaterialCommunityIcons name="arrow-right" size={20} color={c.inkFaint} />
    </Pressable>
  );
};

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const user = useAuthStore((s) => s.user);
  const locale = usePreferencesStore((s) => s.locale);
  const { t } = useTranslation();
  const [selectedIdx, setSelectedIdx] = useState(0);

  const { data: apiDogs, isLoading: dogsLoading } = useQuery({
    queryKey: queryKeys.dogs,
    queryFn: dogsApi.listMine,
    enabled: !!user?.id,
  });

  const dogs = useMemo(
    () => (apiDogs ?? []).map((d) => mapApiDogToDog(d, locale)),
    [apiDogs, locale],
  );

  useEffect(() => {
    useDogsStore.getState().setDogs(dogs);
  }, [dogs]);

  const hasDogs = dogs.length > 0;

  const passports = useMemo<PassportDog[]>(
    () =>
      dogs.map((dog, i) => {
        const api = apiDogs?.[i];
        const year = api?.createdAt
          ? new Date(api.createdAt).getFullYear()
          : undefined;
        return {
          id: dog.id,
          name: dog.name,
          breed: dog.breed || undefined,
          photo: dog.photo,
          lost: dog.status === "lost",
          code: dog.id.replace(/-/g, "").slice(0, 4).toUpperCase(),
          since: year && !Number.isNaN(year) ? String(year) : undefined,
          detailLabel: dog.age !== undefined ? "Edad" : undefined,
          detailValue:
            dog.age === undefined
              ? undefined
              : dog.age < 1
                ? "< 1 AÑO"
                : `${dog.age} ${dog.age === 1 ? "AÑO" : "AÑOS"}`,
        };
      }),
    [dogs, apiDogs],
  );

  // Keep the selection valid if the list shrinks (a dog was removed elsewhere).
  const deckIndex = selectedIdx < passports.length ? selectedIdx : 0;

  const { data: lostReports = [] } = useQuery({
    queryKey: queryKeys.lostReports,
    queryFn: lostReportsApi.getActive,
  });

  const { data: notifications = [], isLoading: notifsLoading } = useQuery({
    queryKey: [...queryKeys.notifications, "home"],
    queryFn: () => notificationsApi.listPaginated({ take: 10 }),
    select: (res) => {
      const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      return res.items
        .filter((n) => new Date(n.createdAt).getTime() >= oneWeekAgo)
        .slice(0, 5);
    },
  });

  const dateLabel = useMemo(
    () =>
      new Date()
        .toLocaleDateString(locale === "en" ? "en-US" : "es-CL", {
          weekday: "short",
          day: "numeric",
          month: "short",
        })
        .replace(/[.,]/g, "")
        .toUpperCase(),
    [locale],
  );

  const dotFor: Record<NotificationKind, { color: string; filled: boolean }> = {
    match: { color: c.safe, filled: true },
    sighting: { color: c.trufa, filled: true },
    system: { color: c.inkFaint, filled: false },
  };

  const enter = (i: number) =>
    reduced
      ? undefined
      : FadeInDown.delay(60 + i * 70)
          .springify()
          .damping(20)
          .stiffness(170);

  const firstName = user?.name?.split(" ")[0] ?? "amigo";
  const reportCount = lostReports.length;

  return (
    <View style={[styles.screen, { backgroundColor: c.paper }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 18 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Greeting ── */}
        <Animated.View entering={enter(0)} style={styles.header}>
          <View style={styles.headerText}>
            <Text style={[styles.mono, { color: c.inkFaint }]}>
              {dateLabel}
            </Text>
            <Text
              style={[styles.greeting, { color: c.ink }]}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              Hola, <Text style={styles.greetingName}>{firstName}</Text>
            </Text>
          </View>
          <Pressable
            onPress={() => router.push("/(tabs)/profile")}
            accessibilityRole="button"
            accessibilityLabel="Perfil"
            style={StyleSheet.flatten([
              styles.headerBtn,
              { borderColor: c.rule },
            ])}
            hitSlop={6}
          >
            <MaterialCommunityIcons
              name="account-outline"
              size={22}
              color={c.ink}
            />
          </Pressable>
        </Animated.View>

        {/* ── Passport deck / loading / empty ── */}
        <Animated.View entering={enter(1)} style={styles.deckWrap}>
          {dogsLoading && !hasDogs ? (
            <View
              style={[styles.placeholder, { backgroundColor: c.paperRaised }]}
            >
              <NosePrint seed={5} size={120} color={c.trufaDeep} />
              <Text style={[styles.mono, { color: c.inkFaint, marginTop: 16 }]}>
                CARGANDO TUS PERROS
              </Text>
            </View>
          ) : hasDogs ? (
            <PassportDeck
              dogs={passports}
              index={deckIndex}
              onIndexChange={setSelectedIdx}
              onOpen={(dog) => router.push(`/dog/${dog.id}` as any)}
              labels={PASSPORT_LABELS}
            />
          ) : (
            <View
              style={[
                styles.placeholder,
                styles.empty,
                { backgroundColor: c.paperRaised },
              ]}
            >
              <NosePrint seed={9} size={96} color={c.inkFaint} />
              <Text style={[styles.emptyTitle, { color: c.ink }]}>
                {t("dogs.home.emptyTitle")}
              </Text>
              <Text style={[styles.emptySub, { color: c.inkMuted }]}>
                {t("dogs.home.emptySubtitle")}
              </Text>
              <Pressable
                onPress={() => router.push("/dog/new")}
                accessibilityRole="button"
                style={({ pressed }) =>
                  StyleSheet.flatten([
                    styles.cta,
                    {
                      backgroundColor: c.action,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ])
                }
              >
                <Text style={[styles.ctaText, { color: c.onAction }]}>
                  {t("dogs.home.emptyCta")}
                </Text>
                <MaterialCommunityIcons
                  name="arrow-right"
                  size={18}
                  color={c.onAction}
                />
              </Pressable>
            </View>
          )}
        </Animated.View>

        {/* ── Actions ── */}
        {hasDogs && (
          <Animated.View
            entering={enter(2)}
            style={[styles.rows, { borderColor: c.rule }]}
          >
            <ActionRow
              icon="line-scan"
              iconColor={c.trufaDeep}
              title="Escanear trufa"
              subtitle="Actualizar registro"
              href="/(tabs)/scan"
              c={c}
            />
            <ActionRow
              icon="alert-circle-outline"
              iconColor={c.lost}
              title="Reportar perdido"
              subtitle="Activar alerta"
              href="/report-lost"
              c={c}
            />
          </Animated.View>
        )}

        {/* ── Cerca de ti ── */}
        <Animated.View entering={enter(3)}>
          <Pressable
            onPress={() => router.push("/map")}
            accessibilityRole="button"
            accessibilityLabel={`Cerca de ti. ${reportCount} reportes activos. Ver mapa.`}
            style={({ pressed }) =>
              StyleSheet.flatten([
                styles.radarPanel,
                { backgroundColor: c.panel, opacity: pressed ? 0.92 : 1 },
              ])
            }
          >
            <View style={styles.radarArt}>
              <Radar
                size={300}
                ringColor={c.panelRule}
                accent={c.trufa}
                dotColor={c.onPanel}
                pings={reportCount}
              />
            </View>
            <Text style={[styles.mono, { color: c.onPanelMuted }]}>
              CERCA DE TI
            </Text>
            <View style={styles.radarCount}>
              <Text style={[styles.radarNumber, { color: c.onPanel }]}>
                {String(reportCount).padStart(2, "0")}
              </Text>
              <View style={styles.radarCountText}>
                <Text style={[styles.radarLabel, { color: c.onPanel }]}>
                  {reportCount === 1 ? "reporte activo" : "reportes activos"}
                </Text>
                <Text style={[styles.mono, { color: c.onPanelMuted }]}>
                  A MENOS DE 2 KM
                </Text>
              </View>
            </View>
            <View style={styles.radarLink}>
              <Text style={[styles.link, { color: c.trufa }]}>Ver mapa</Text>
              <MaterialCommunityIcons
                name="arrow-top-right"
                size={16}
                color={c.trufa}
              />
            </View>
          </Pressable>
        </Animated.View>

        {/* ── Actividad reciente ── */}
        <Animated.View entering={enter(4)} style={styles.activity}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: c.ink }]}>
              Actividad reciente
            </Text>
            <Pressable
              onPress={() => router.push("/(tabs)/notifications")}
              hitSlop={10}
              accessibilityRole="link"
            >
              <Text style={[styles.link, { color: c.trufaDeep }]}>
                Ver todo
              </Text>
            </Pressable>
          </View>

          {notifsLoading ? (
            <Text style={[styles.mono, { color: c.inkFaint, marginTop: 16 }]}>
              CARGANDO…
            </Text>
          ) : notifications.length === 0 ? (
            <Text style={[styles.emptyActivity, { color: c.inkMuted }]}>
              Sin actividad esta semana
            </Text>
          ) : (
            <View style={styles.timeline}>
              <View
                style={[styles.timelineLine, { backgroundColor: c.rule }]}
              />
              {notifications.map((item) => {
                const dot = dotFor[item.type] ?? dotFor.system;
                return (
                  <View key={item.id} style={styles.timelineItem}>
                    <View
                      style={[
                        styles.timelineDot,
                        dot.filled
                          ? { backgroundColor: dot.color }
                          : {
                              backgroundColor: c.paper,
                              borderWidth: 1.5,
                              borderColor: dot.color,
                            },
                      ]}
                    />
                    <Text style={[styles.timelineMsg, { color: c.ink }]}>
                      {item.title || item.message}
                    </Text>
                    <Text
                      style={[styles.mono, { color: c.inkFaint, marginTop: 2 }]}
                    >
                      {timeAgo(item.createdAt).toUpperCase()}
                    </Text>
                  </View>
                );
              })}
            </View>
          )}
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  mono: { fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4 },

  header: { flexDirection: "row", alignItems: "flex-end", gap: 12 },
  headerText: { flex: 1 },
  greeting: {
    fontFamily: fonts.displayMedium,
    fontSize: 40,
    lineHeight: 46,
    marginTop: 4,
  },
  greetingName: { fontFamily: fonts.displayItalic },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },

  deckWrap: { marginTop: 22 },
  placeholder: {
    height: 348,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  empty: { height: undefined, paddingVertical: 32 },
  emptyTitle: {
    fontFamily: fonts.displayMedium,
    fontSize: 28,
    lineHeight: 32,
    textAlign: "center",
    marginTop: 12,
  },
  emptySub: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    textAlign: "center",
    marginTop: 8,
  },
  cta: {
    height: 56,
    borderRadius: 18,
    paddingHorizontal: 24,
    marginTop: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ctaText: { fontFamily: fonts.heading, fontSize: 16 },

  rows: { marginTop: 26, borderTopWidth: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 68,
    borderBottomWidth: 1,
  },
  rowText: { flex: 1 },
  rowTitle: { fontFamily: fonts.heading, fontSize: 17, marginBottom: 2 },

  radarPanel: {
    marginTop: 28,
    borderRadius: 28,
    padding: 22,
    height: 204,
    overflow: "hidden",
  },
  radarArt: { position: "absolute", right: -70, top: -48 },
  radarCount: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 12,
    marginTop: "auto",
  },
  radarNumber: { fontFamily: fonts.mono, fontSize: 56, lineHeight: 60 },
  radarCountText: { paddingBottom: 8 },
  radarLabel: { fontFamily: fonts.heading, fontSize: 17, marginBottom: 2 },
  radarLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 10,
  },
  link: { fontFamily: fonts.heading, fontSize: 14 },

  activity: { marginTop: 32 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
  },
  sectionTitle: { fontFamily: fonts.heading, fontSize: 19 },
  emptyActivity: { fontFamily: fonts.body, fontSize: 15, marginTop: 14 },
  timeline: { marginTop: 18, paddingLeft: 24 },
  timelineLine: { position: "absolute", left: 5, top: 8, bottom: 22, width: 1 },
  timelineItem: { paddingBottom: 18 },
  timelineDot: {
    position: "absolute",
    left: -24,
    top: 6,
    width: 11,
    height: 11,
    borderRadius: 6,
  },
  timelineMsg: { fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 21 },
});
