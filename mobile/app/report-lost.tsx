import React from "react";
import { View, StyleSheet, Pressable, Image, Text } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Animated, {
  FadeInDown,
  useReducedMotion,
} from "react-native-reanimated";
import { fonts, useAppTheme } from "../src/theme";
import { FormScaffold, Mono, NavRow } from "../src/components/passport";
import { haptics } from "../src/lib/haptics";
import { dogsApi, mapApiDogToDog } from "../src/api/dogs";
import { queryKeys } from "../src/lib/queryClient";
import { useAuthStore } from "../src/store/auth";
import { usePreferencesStore } from "../src/store/preferences";
import { useTranslation } from "../src/i18n";

export default function ReportLostPickerScreen() {
  const router = useRouter();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const user = useAuthStore((s) => s.user);
  const locale = usePreferencesStore((s) => s.locale);
  const { t } = useTranslation();

  const { data: apiDogs = [] } = useQuery({
    queryKey: queryKeys.dogs,
    queryFn: dogsApi.listMine,
    enabled: !!user?.id,
  });

  const dogs = apiDogs.map((d) => mapApiDogToDog(d, locale));

  const chooseDog = (dogId: string) => {
    router.replace({ pathname: "/report-lost/[dogId]", params: { dogId } });
  };

  const goOtherDog = () => {
    router.replace("/found-dog");
  };

  const enter = (delay: number) =>
    reduced ? undefined : FadeInDown.delay(delay).springify().damping(18);

  return (
    <FormScaffold
      modal
      backIcon="close"
      title={t("reportLost.pickerTitle")}
      subtitle={t("reportLost.pickerSubtitle")}
      onBack={() => router.back()}
    >
      {dogs.length > 0 ? (
        <Animated.View entering={enter(0)}>
          <View style={[styles.sectionHead, { borderColor: c.rule }]}>
            <Mono color={c.inkFaint}>
              {t("reportLost.myDogsHeader").toUpperCase()}
            </Mono>
          </View>
          {dogs.map((dog) => {
            const isLost = dog.status === "lost";
            const statusLabel = isLost
              ? t("reportLost.alreadyReported")
              : t("reportLost.safeBadge");
            const statusColor = isLost ? c.lost : c.safe;
            return (
              <Pressable
                key={dog.id}
                accessibilityRole="button"
                accessibilityLabel={`${dog.name}. ${statusLabel}`}
                accessibilityState={{ disabled: isLost }}
                style={({ pressed }) => [
                  styles.dogRow,
                  {
                    borderColor: c.rule,
                    opacity: isLost ? 0.55 : pressed ? 0.6 : 1,
                  },
                ]}
                onPress={() => {
                  if (isLost) return;
                  haptics.tap();
                  chooseDog(dog.id);
                }}
                disabled={isLost}
              >
                {dog.photo ? (
                  <Image
                    source={{ uri: dog.photo }}
                    style={[styles.dogAvatar, { borderColor: c.rule }]}
                  />
                ) : (
                  <View
                    style={[
                      styles.dogAvatar,
                      styles.dogAvatarFb,
                      { backgroundColor: c.paperSunk, borderColor: c.rule },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="dog"
                      size={24}
                      color={c.inkFaint}
                    />
                  </View>
                )}
                <View style={styles.dogInfo}>
                  <Text
                    style={[styles.dogName, { color: c.ink }]}
                    numberOfLines={1}
                  >
                    {dog.name}
                  </Text>
                  <Text
                    style={[styles.dogBreed, { color: c.inkMuted }]}
                    numberOfLines={1}
                  >
                    {dog.breed || "—"}
                  </Text>
                  <View style={styles.statusLine}>
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: statusColor },
                      ]}
                    />
                    <Mono color={statusColor}>{statusLabel.toUpperCase()}</Mono>
                  </View>
                </View>
                {!isLost && (
                  <MaterialCommunityIcons
                    name="arrow-right"
                    size={20}
                    color={c.inkFaint}
                  />
                )}
              </Pressable>
            );
          })}
        </Animated.View>
      ) : (
        <Animated.View
          entering={enter(0)}
          style={[styles.empty, { borderColor: c.rule }]}
        >
          <Text style={[styles.emptyTitle, { color: c.ink }]}>
            {t("reportLost.emptyDogsTitle")}
          </Text>
          <Text style={[styles.emptySub, { color: c.inkMuted }]}>
            {t("reportLost.emptyDogsSubtitle")}
          </Text>
        </Animated.View>
      )}

      <Animated.View entering={enter(80)}>
        <View style={styles.dividerRow}>
          <View style={[styles.dividerLine, { backgroundColor: c.rule }]} />
          <Mono color={c.inkFaint}>
            {t("reportLost.dividerOr").toUpperCase()}
          </Mono>
          <View style={[styles.dividerLine, { backgroundColor: c.rule }]} />
        </View>

        <NavRow
          icon="line-scan"
          title={t("reportLost.otherDogTitle")}
          subtitle={t("reportLost.otherDogSubtitle")}
          onPress={goOtherDog}
        />
      </Animated.View>
    </FormScaffold>
  );
}

const styles = StyleSheet.create({
  sectionHead: {
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  dogRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    minHeight: 84,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  dogAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
  },
  dogAvatarFb: {
    alignItems: "center",
    justifyContent: "center",
  },
  dogInfo: {
    flex: 1,
  },
  dogName: {
    fontFamily: fonts.heading,
    fontSize: 18,
  },
  dogBreed: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  statusLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  empty: {
    paddingVertical: 20,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    gap: 6,
  },
  emptyTitle: {
    fontFamily: fonts.heading,
    fontSize: 18,
  },
  emptySub: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
});
