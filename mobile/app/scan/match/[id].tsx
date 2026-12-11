import React, { useEffect } from "react";
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import { api } from "../../../src/api/mockApi";
import {
  biometricsApi,
  isScanEventId,
  mapScanToMatch,
} from "../../../src/api/biometrics";
import { usePreferencesStore } from "../../../src/store/preferences";
import { queryKeys } from "../../../src/lib/queryClient";
import { fonts, useAppTheme } from "../../../src/theme";
import { haptics } from "../../../src/lib/haptics";
import {
  Button,
  ConfidenceDial,
  DataField,
  Mono,
  Stamp,
  TopBar,
} from "../../../src/components/passport";

export default function MatchDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();

  const locale = usePreferencesStore((state) => state.locale);

  const { data: match, isLoading } = useQuery({
    queryKey: queryKeys.match(id!),
    queryFn: async () =>
      isScanEventId(id!)
        ? (mapScanToMatch(await biometricsApi.getScan(id!), locale) ?? null)
        : ((await api.fetchMatch(id!)) ?? null),
    enabled: !!id,
  });

  const found = !!match;
  useEffect(() => {
    if (found) haptics.success();
  }, [found]);

  if (isLoading) {
    return (
      <View style={[styles.screen, { backgroundColor: c.paper }]}>
        <TopBar title="Resultado" onBack={() => router.back()} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={c.trufa} />
        </View>
      </View>
    );
  }

  if (!match) {
    return (
      <View style={[styles.screen, { backgroundColor: c.paper }]}>
        <TopBar title="Resultado" onBack={() => router.back()} />
        <View style={styles.center}>
          <Text style={[styles.emptyText, { color: c.inkMuted }]}>
            No se encontró el resultado
          </Text>
        </View>
      </View>
    );
  }

  const dog = match.registeredDog;
  const tone = (value: number) =>
    value >= 80 ? c.safe : value >= 60 ? c.trufaDeep : c.lost;
  const confidenceLabel =
    match.confidence >= 80
      ? "Coincidencia alta"
      : match.confidence >= 60
        ? "Coincidencia probable"
        : "Coincidencia baja";
  const sexLabel =
    dog.sex === "male" ? "Macho" : dog.sex === "female" ? "Hembra" : "—";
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
      : FadeInDown.delay(200 + i * 80)
          .springify()
          .damping(20)
          .stiffness(170);

  return (
    <View style={[styles.screen, { backgroundColor: c.paper }]}>
      <TopBar title="Resultado" onBack={() => router.back()} />
      <Animated.ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Dial with the dog in the centre */}
        <View style={styles.dialWrap}>
          <ConfidenceDial
            value={match.confidence}
            size={230}
            color={tone(match.confidence)}
            hideValue
          />
          <View style={styles.dialPhotoWrap} pointerEvents="none">
            {dog.photo ? (
              <Image source={{ uri: dog.photo }} style={styles.dialPhoto} />
            ) : (
              <View
                style={[
                  styles.dialPhoto,
                  styles.photoFallback,
                  { backgroundColor: c.paperSunk },
                ]}
              >
                <MaterialCommunityIcons
                  name="dog"
                  size={56}
                  color={c.inkFaint}
                />
              </View>
            )}
          </View>
        </View>

        <View style={styles.heading}>
          <View style={styles.stampRow}>
            <Stamp label="Coincidencia" color={c.trufaDeep} delay={1300} />
          </View>
          <Text style={[styles.confidence, { color: tone(match.confidence) }]}>
            {match.confidence}%
            <Text style={[styles.confidenceLabel, { color: c.inkMuted }]}>
              {" "}
              {confidenceLabel}
            </Text>
          </Text>
          <Text
            style={[styles.title, { color: c.ink }]}
            numberOfLines={2}
            adjustsFontSizeToFit
          >
            Es <Text style={styles.titleItalic}>{dog.name}</Text>
          </Text>
          {!!dog.breed && (
            <Text style={[styles.breed, { color: c.inkMuted }]}>
              {dog.breed}
            </Text>
          )}
        </View>

        <Animated.View
          entering={enter(0)}
          style={[styles.grid, { borderColor: c.rule }]}
        >
          <DataField label="Sexo" value={sexLabel} />
          <DataField label="Edad" value={dog.age ? `${dog.age} años` : "—"} />
          <View style={[styles.gridRule, { backgroundColor: c.rule }]} />
          <DataField label="Color" value={dog.color ?? "—"} />
          <DataField label="Tamaño" value={sizeLabel} />
        </Animated.View>

        {/* Breakdown */}
        <Animated.View entering={enter(1)} style={styles.section}>
          <Mono color={c.inkFaint}>DESGLOSE DE COINCIDENCIA</Mono>
          {match.breakdown.map((item) => (
            <View key={item.label} style={styles.breakdownItem}>
              <View style={styles.breakdownHead}>
                <Text style={[styles.breakdownLabel, { color: c.ink }]}>
                  {item.label}
                </Text>
                <Text
                  style={[styles.breakdownValue, { color: tone(item.value) }]}
                >
                  {item.value}%
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: c.rule }]}>
                <View
                  style={[
                    styles.trackFill,
                    {
                      width: `${Math.max(0, Math.min(100, item.value))}%`,
                      backgroundColor: tone(item.value),
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </Animated.View>

        {/* Owner */}
        {match.owner && (
          <Animated.View
            entering={enter(2)}
            style={[styles.owner, { backgroundColor: c.panel }]}
          >
            <Mono color={c.onPanelMuted}>DUEÑO</Mono>
            <View style={styles.ownerRow}>
              {match.owner.avatar ? (
                <Image
                  source={{ uri: match.owner.avatar }}
                  style={styles.ownerAvatar}
                />
              ) : (
                <View
                  style={[
                    styles.ownerAvatar,
                    styles.photoFallback,
                    { backgroundColor: c.panelRaised },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="account"
                    size={24}
                    color={c.onPanelMuted}
                  />
                </View>
              )}
              <View style={styles.ownerText}>
                <Text style={[styles.ownerName, { color: c.onPanel }]}>
                  {match.owner.name}
                </Text>
                {match.owner.phone && (
                  <Text style={[styles.ownerPhone, { color: c.onPanelMuted }]}>
                    {match.owner.phone}
                  </Text>
                )}
              </View>
            </View>
            {match.owner.phone && (
              <Button
                label="Contactar"
                icon="phone"
                variant="accent"
                style={styles.contact}
                onPress={() =>
                  Linking.openURL(
                    `tel:${match.owner!.phone!.replace(/\s/g, "")}`,
                  )
                }
              />
            )}
          </Animated.View>
        )}

        <Animated.View entering={enter(3)} style={styles.actions}>
          <Button
            label="Ver perfil completo"
            onPress={() =>
              router.push({ pathname: "/dog/[id]", params: { id: dog.id } })
            }
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace("/(tabs)")}
            hitSlop={10}
            style={styles.ghost}
          >
            <Text style={[styles.ghostText, { color: c.inkMuted }]}>
              Volver al inicio
            </Text>
          </Pressable>
        </Animated.View>
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  emptyText: { fontFamily: fonts.body, fontSize: 16 },
  content: { paddingHorizontal: 20, paddingTop: 8 },
  dialWrap: { alignSelf: "center", width: 230, height: 230 },
  dialPhotoWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  dialPhoto: { width: 168, height: 168, borderRadius: 84 },
  photoFallback: { alignItems: "center", justifyContent: "center" },
  stampRow: { flexDirection: "row", justifyContent: "center" },
  heading: { alignItems: "center", marginTop: 18 },
  confidence: { fontFamily: fonts.monoMedium, fontSize: 22, marginTop: 14 },
  confidenceLabel: { fontFamily: fonts.bodyMedium, fontSize: 14 },
  title: {
    fontFamily: fonts.displayMedium,
    fontSize: 40,
    lineHeight: 44,
    textAlign: "center",
    marginTop: 6,
  },
  titleItalic: { fontFamily: fonts.displayItalic },
  breed: { fontFamily: fonts.bodyMedium, fontSize: 16, marginTop: 2 },
  grid: {
    marginTop: 24,
    flexDirection: "row",
    flexWrap: "wrap",
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  gridRule: { width: "100%", height: 1 },
  section: { marginTop: 24 },
  breakdownItem: { marginTop: 14 },
  breakdownHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  breakdownLabel: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  breakdownValue: { fontFamily: fonts.monoMedium, fontSize: 14 },
  track: { height: 4, borderRadius: 2, marginTop: 8, overflow: "hidden" },
  trackFill: { height: 4, borderRadius: 2 },
  owner: { marginTop: 28, borderRadius: 28, padding: 22 },
  ownerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginTop: 14,
  },
  ownerAvatar: { width: 52, height: 52, borderRadius: 26 },
  ownerText: { flex: 1 },
  ownerName: { fontFamily: fonts.heading, fontSize: 18 },
  ownerPhone: { fontFamily: fonts.mono, fontSize: 13, marginTop: 3 },
  contact: { marginTop: 18 },
  actions: { marginTop: 28, gap: 12 },
  ghost: { alignSelf: "center", paddingVertical: 8 },
  ghostText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
});
