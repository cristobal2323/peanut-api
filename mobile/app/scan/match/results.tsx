import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import { api } from "../../../src/api/mockApi";
import { AppearanceCandidate } from "../../../src/types";
import { fonts, useAppTheme } from "../../../src/theme";
import { haptics } from "../../../src/lib/haptics";
import {
  Button,
  Mono,
  NosePrint,
  TopBar,
  seedFromId,
} from "../../../src/components/passport";

export default function AppearanceResultsScreen() {
  const { imageUri } = useLocalSearchParams<{ imageUri: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();

  const [loading, setLoading] = useState(true);
  const [candidates, setCandidates] = useState<AppearanceCandidate[]>([]);

  useEffect(() => {
    if (!imageUri) return;
    api.searchByAppearance(imageUri).then((res) => {
      setCandidates(res.candidates);
      setLoading(false);
    });
  }, [imageUri]);

  const tone = (value: number) =>
    value >= 80 ? c.safe : value >= 60 ? c.trufaDeep : c.lost;
  const enter = (i: number) =>
    reduced
      ? undefined
      : FadeInDown.delay(80 + i * 70)
          .springify()
          .damping(20)
          .stiffness(170);

  return (
    <View style={[styles.screen, { backgroundColor: c.paper }]}>
      <TopBar title="Resultados" onBack={() => router.back()} />

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={c.trufa} />
          <Text style={[styles.loadingText, { color: c.inkMuted }]}>
            Buscando coincidencias...
          </Text>
        </View>
      ) : (
        <Animated.ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingBottom: insets.bottom + 32 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Uploaded image preview */}
          {imageUri && (
            <View style={styles.previewRow}>
              <Image
                source={{ uri: imageUri }}
                style={[styles.previewImage, { backgroundColor: c.paperSunk }]}
              />
              <Mono color={c.inkFaint}>IMAGEN ANALIZADA</Mono>
            </View>
          )}

          {candidates.length > 0 ? (
            <>
              <Text
                accessibilityRole="header"
                style={[styles.title, { color: c.ink }]}
              >
                Encontramos {candidates.length} posible
                {candidates.length > 1 ? "s" : ""}{" "}
                <Text style={styles.titleItalic}>
                  coincidencia
                  {candidates.length > 1 ? "s" : ""}
                </Text>
              </Text>

              <View style={[styles.list, { borderColor: c.rule }]}>
                {candidates.map((candidate, index) => {
                  const color = tone(candidate.confidence);
                  return (
                    <Animated.View
                      key={candidate.matchId}
                      entering={enter(index)}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${candidate.dog.name}. ${candidate.dog.breed}. Confianza ${candidate.confidence}%`}
                        style={({ pressed }) => [
                          styles.row,
                          { borderColor: c.rule, opacity: pressed ? 0.6 : 1 },
                        ]}
                        onPress={() => {
                          haptics.tap();
                          router.push({
                            pathname: "/scan/match/[id]",
                            params: { id: candidate.matchId },
                          });
                        }}
                      >
                        <View style={styles.rowTop}>
                          {candidate.dog.photo ? (
                            <Image
                              source={{ uri: candidate.dog.photo }}
                              style={[
                                styles.photo,
                                { backgroundColor: c.paperSunk },
                              ]}
                            />
                          ) : (
                            <View
                              style={[
                                styles.photo,
                                styles.photoPlaceholder,
                                { backgroundColor: c.paperSunk },
                              ]}
                            >
                              <NosePrint
                                seed={seedFromId(candidate.dog.id)}
                                size={52}
                                color={c.inkFaint}
                                draw={false}
                              />
                            </View>
                          )}
                          <View style={styles.rowInfo}>
                            <Mono color={c.inkFaint}>
                              {String(index + 1).padStart(2, "0")}
                            </Mono>
                            <Text
                              style={[styles.rowName, { color: c.ink }]}
                              numberOfLines={1}
                            >
                              {candidate.dog.name}
                            </Text>
                            <Text
                              style={[styles.rowBreed, { color: c.inkMuted }]}
                              numberOfLines={1}
                            >
                              {candidate.dog.breed}
                            </Text>
                          </View>
                          <MaterialCommunityIcons
                            name="arrow-right"
                            size={20}
                            color={c.inkFaint}
                          />
                        </View>

                        <View style={styles.scoreRow}>
                          <Mono color={c.inkFaint}>CONFIANZA</Mono>
                          <Text style={[styles.scoreValue, { color }]}>
                            {candidate.confidence}%
                          </Text>
                        </View>
                        <View
                          style={[styles.track, { backgroundColor: c.rule }]}
                        >
                          <View
                            style={[
                              styles.trackFill,
                              {
                                width: `${Math.max(0, Math.min(100, candidate.confidence))}%`,
                                backgroundColor: color,
                              },
                            ]}
                          />
                        </View>
                      </Pressable>
                    </Animated.View>
                  );
                })}
              </View>

              <View style={styles.tip}>
                <MaterialCommunityIcons
                  name="lightbulb-on-outline"
                  size={22}
                  color={c.trufaDeep}
                />
                <View style={styles.tipText}>
                  <Text style={[styles.tipTitle, { color: c.ink }]}>
                    Mayor precisión
                  </Text>
                  <Text style={[styles.tipBody, { color: c.inkMuted }]}>
                    Para una identificación más precisa, intenta escanear la
                    trufa del perro.
                  </Text>
                </View>
              </View>
            </>
          ) : (
            <View style={styles.emptyState}>
              <NosePrint seed={7} size={96} color={c.inkFaint} />
              <Text
                accessibilityRole="header"
                style={[styles.emptyTitle, { color: c.ink }]}
              >
                No encontramos coincidencias
              </Text>
              <Text style={[styles.emptyBody, { color: c.inkMuted }]}>
                Intenta escanear la trufa del perro para mayor precisión
              </Text>

              <Button
                label="Intentar con escaneo de trufa"
                style={styles.emptyButton}
                onPress={() => router.replace("/scan/identify")}
              />
              <Pressable
                accessibilityRole="button"
                hitSlop={10}
                style={({ pressed }) => [
                  styles.ghost,
                  { opacity: pressed ? 0.6 : 1 },
                ]}
                onPress={() => router.replace("/(tabs)")}
              >
                <Text style={[styles.ghostText, { color: c.inkMuted }]}>
                  Volver al inicio
                </Text>
              </Pressable>
            </View>
          )}
        </Animated.ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loadingWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  loadingText: { fontFamily: fonts.bodyMedium, fontSize: 15 },
  content: { paddingHorizontal: 20, paddingTop: 8 },

  // Preview
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 20,
  },
  previewImage: { width: 56, height: 56, borderRadius: 14 },

  // Results
  title: {
    fontFamily: fonts.displayMedium,
    fontSize: 34,
    lineHeight: 38,
  },
  titleItalic: { fontFamily: fonts.displayItalic },
  list: { marginTop: 24, borderBottomWidth: 1 },
  row: { paddingVertical: 18, borderTopWidth: 1 },
  rowTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  photo: { width: 64, height: 64, borderRadius: 18 },
  photoPlaceholder: { alignItems: "center", justifyContent: "center" },
  rowInfo: { flex: 1 },
  rowName: { fontFamily: fonts.heading, fontSize: 18, marginTop: 3 },
  rowBreed: { fontFamily: fonts.body, fontSize: 14, marginTop: 1 },
  scoreRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginTop: 14,
  },
  scoreValue: { fontFamily: fonts.monoMedium, fontSize: 14 },
  track: { height: 4, borderRadius: 2, marginTop: 8, overflow: "hidden" },
  trackFill: { height: 4, borderRadius: 2 },

  // Tip
  tip: { flexDirection: "row", gap: 14, paddingVertical: 20 },
  tipText: { flex: 1 },
  tipTitle: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  tipBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },

  // Empty state
  emptyState: { alignItems: "center", paddingVertical: 40 },
  emptyTitle: {
    fontFamily: fonts.displayMedium,
    fontSize: 28,
    lineHeight: 33,
    textAlign: "center",
    marginTop: 20,
  },
  emptyBody: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    textAlign: "center",
    marginTop: 8,
  },
  emptyButton: { alignSelf: "stretch", marginTop: 28 },
  ghost: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
    marginTop: 8,
  },
  ghostText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
});
