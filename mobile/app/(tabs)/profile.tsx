import React, { useMemo } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuthStore } from "../../src/store/auth";
import { useDogsStore } from "../../src/store/dogs";
import { fonts, useAppTheme } from "../../src/theme";
import { api } from "../../src/api/mockApi";
import { dogsApi, mapApiDogToDog } from "../../src/api/dogs";
import { usePreferencesStore } from "../../src/store/preferences";
import { http } from "../../src/api/http";
import { queryKeys } from "../../src/lib/queryClient";
import {
  Button,
  CircleButton,
  EmptyNote,
  Mono,
  NavRow,
} from "../../src/components/passport";

export default function ProfileScreen() {
  const user = useAuthStore((state) => state.user);
  const storedDogs = useDogsStore((state) => state.dogs);
  const locale = usePreferencesStore((state) => state.locale);
  const logout = useAuthStore((state) => state.logout);
  const router = useRouter();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const { c } = useAppTheme();

  const { data: stats } = useQuery({
    queryKey: queryKeys.userStats(user?.id ?? "guest"),
    queryFn: () => api.fetchUserStats(user?.id ?? "guest"),
  });

  // Same cached query as Home, so the list is right even when this tab opens first.
  const { data: apiDogs } = useQuery({
    queryKey: queryKeys.dogs,
    queryFn: dogsApi.listMine,
  });
  const dogs = useMemo(
    () =>
      apiDogs ? apiDogs.map((d) => mapApiDogToDog(d, locale)) : storedDogs,
    [apiDogs, locale, storedDogs],
  );

  const handleLogout = async () => {
    try {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      const pushToken = await Notifications.getExpoPushTokenAsync({
        projectId,
      });
      await http("/notifications/push-token", {
        method: "DELETE",
        body: JSON.stringify({ token: pushToken.data }),
      });
    } catch {}
    logout();
    qc.clear();
    router.replace("/(auth)/login");
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.paper }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 18 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.topRow}>
          <Mono color={c.inkFaint}>PERFIL</Mono>
          <CircleButton
            icon="cog-outline"
            label="Ajustes"
            tone="line"
            onPress={() => router.push("/settings")}
          />
        </View>

        {/* Identity */}
        <View style={styles.identity}>
          {user?.avatarUrl ? (
            <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
          ) : (
            <View
              style={[
                styles.avatar,
                styles.avatarFallback,
                { backgroundColor: c.panel },
              ]}
            >
              <Text style={[styles.avatarInitial, { color: c.trufa }]}>
                {(user?.name?.charAt(0) ?? "P").toUpperCase()}
              </Text>
            </View>
          )}
          <View style={styles.identityText}>
            <Text
              style={[styles.userName, { color: c.ink }]}
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {user?.name ?? "Invitado"}
            </Text>
            <Text
              style={[styles.userEmail, { color: c.inkMuted }]}
              numberOfLines={1}
            >
              {user?.email ?? "—"}
            </Text>
          </View>
          <CircleButton
            icon="pencil-outline"
            label="Editar perfil"
            tone="line"
            onPress={() => router.push("/profile/edit")}
          />
        </View>

        {/* Stats */}
        <View style={[styles.stats, { borderColor: c.rule }]}>
          <View style={styles.statPress}>
            <Stat value={dogs.length} label="Perros" />
          </View>
          <View style={[styles.statRule, { backgroundColor: c.rule }]} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${stats?.reports ?? 0} reportes. Ver mis reportes`}
            style={({ pressed }) => [
              styles.statPress,
              { opacity: pressed ? 0.6 : 1 },
            ]}
            onPress={() => router.push("/my-reports")}
          >
            <Stat value={stats?.reports ?? 0} label="Reportes" link />
          </Pressable>
          <View style={[styles.statRule, { backgroundColor: c.rule }]} />
          <View style={styles.statPress}>
            <Stat value={stats?.helps ?? 0} label="Ayudas" />
          </View>
        </View>

        {/* My dogs */}
        <View style={styles.sectionHead}>
          <Mono color={c.inkFaint}>MIS PERROS</Mono>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Agregar perro"
            hitSlop={12}
            style={({ pressed }) => [
              styles.addBtn,
              { opacity: pressed ? 0.6 : 1 },
            ]}
            onPress={() => router.push("/dog/new")}
          >
            <MaterialCommunityIcons name="plus" size={16} color={c.trufaDeep} />
            <Text style={[styles.addText, { color: c.trufaDeep }]}>
              Agregar
            </Text>
          </Pressable>
        </View>

        <View style={[styles.rows, { borderColor: c.rule }]}>
          {dogs.length === 0 ? (
            <EmptyNote icon="dog" message="No tienes perros registrados" />
          ) : (
            dogs.map((dog) => {
              const lost = dog.status === "lost";
              return (
                <Pressable
                  key={dog.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${dog.name}, ${lost ? "perdido" : "seguro"}`}
                  style={({ pressed }) => [
                    styles.dogRow,
                    { borderColor: c.rule, opacity: pressed ? 0.6 : 1 },
                  ]}
                  onPress={() =>
                    router.push({
                      pathname: "/dog/[id]",
                      params: { id: dog.id },
                    })
                  }
                >
                  {dog.photo ? (
                    <Image
                      source={{ uri: dog.photo }}
                      style={styles.dogAvatar}
                    />
                  ) : (
                    <View
                      style={[
                        styles.dogAvatar,
                        styles.avatarFallback,
                        { backgroundColor: c.paperSunk },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name="dog"
                        size={24}
                        color={c.inkFaint}
                      />
                    </View>
                  )}
                  <View style={styles.dogText}>
                    <Text
                      style={[styles.dogName, { color: c.ink }]}
                      numberOfLines={1}
                    >
                      {dog.name}
                    </Text>
                    {!!dog.breed && (
                      <Text
                        style={[styles.dogBreed, { color: c.inkMuted }]}
                        numberOfLines={1}
                      >
                        {dog.breed}
                      </Text>
                    )}
                  </View>
                  <View style={styles.dogStatus}>
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: lost ? c.lost : c.safe },
                      ]}
                    />
                    <Mono color={lost ? c.lost : c.safe}>
                      {lost ? "PERDIDO" : "SEGURO"}
                    </Mono>
                  </View>
                  <MaterialCommunityIcons
                    name="arrow-right"
                    size={20}
                    color={c.inkFaint}
                  />
                </Pressable>
              );
            })
          )}
        </View>

        <View style={styles.links}>
          <NavRow
            icon="map-marker-radius-outline"
            iconColor={c.found}
            title="Zonas de interés"
            subtitle="Mapa de reportes cercanos"
            onPress={() => router.push("/map")}
          />
        </View>

        <Button
          label="Cerrar sesión"
          icon="logout"
          variant="danger"
          onPress={handleLogout}
          style={styles.logout}
        />

        <Mono color={c.inkFaint} style={styles.version}>
          TRUFA ID V0.1.0
        </Mono>
      </ScrollView>
    </View>
  );
}

function Stat({
  value,
  label,
  link,
}: {
  value: number;
  label: string;
  link?: boolean;
}) {
  const { c } = useAppTheme();
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: c.ink }]}>
        {String(value).padStart(2, "0")}
      </Text>
      <View style={styles.statLabel}>
        <Mono color={link ? c.trufaDeep : c.inkMuted}>
          {label.toUpperCase()}
        </Mono>
        {link && (
          <MaterialCommunityIcons
            name="arrow-right"
            size={12}
            color={c.trufaDeep}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  identity: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginTop: 14,
  },
  avatar: { width: 72, height: 72, borderRadius: 36 },
  avatarFallback: { alignItems: "center", justifyContent: "center" },
  avatarInitial: { fontFamily: fonts.display, fontSize: 32 },
  identityText: { flex: 1, minWidth: 0 },
  userName: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34 },
  userEmail: { fontFamily: fonts.body, fontSize: 14, marginTop: 2 },
  stats: {
    flexDirection: "row",
    alignItems: "stretch",
    marginTop: 24,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  statPress: { flex: 1, flexBasis: 0 },
  statRule: { width: 1 },
  stat: { paddingVertical: 16, paddingHorizontal: 12 },
  statValue: { fontFamily: fonts.mono, fontSize: 30, lineHeight: 34 },
  statLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 30,
    marginBottom: 10,
  },
  addBtn: { flexDirection: "row", alignItems: "center", gap: 3 },
  addText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
  rows: { borderTopWidth: 1 },
  dogRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  dogAvatar: { width: 56, height: 56, borderRadius: 18 },
  dogText: { flex: 1, minWidth: 0 },
  dogName: { fontFamily: fonts.heading, fontSize: 18 },
  dogBreed: { fontFamily: fonts.body, fontSize: 14, marginTop: 1 },
  dogStatus: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  links: { marginTop: 16 },
  logout: { marginTop: 28 },
  version: { textAlign: "center", marginTop: 20 },
});
