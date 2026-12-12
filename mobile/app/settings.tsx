import React from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import {
  Button,
  Mono,
  TopBar,
  type IconName,
} from "../src/components/passport";
import { Switch } from "../src/components/passport/form";
import {
  usePreferencesStore,
  NotificationPrefs,
} from "../src/store/preferences";
import { useAuthStore } from "../src/store/auth";
import { notificationsApi } from "../src/api/notifications";
import { http } from "../src/api/http";
import { fonts, useAppTheme } from "../src/theme";
import { haptics } from "../src/lib/haptics";

export default function SettingsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const notifications = usePreferencesStore((s) => s.notifications);
  const setNotificationPref = usePreferencesStore((s) => s.setNotificationPref);
  const setThemeMode = usePreferencesStore((s) => s.setThemeMode);
  const logout = useAuthStore((s) => s.logout);

  const settingsKeyMap: Partial<Record<keyof NotificationPrefs, string>> = {
    nearby: "nearbyEnabled",
    matches: "matchesEnabled",
    sightings: "sightingsEnabled",
    emailDigest: "emailEnabled",
  };

  const handleNotifPref = (key: keyof NotificationPrefs, value: boolean) => {
    setNotificationPref(key, value);
    const apiKey = settingsKeyMap[key];
    if (apiKey) {
      notificationsApi.updateSettings({ [apiKey]: value }).catch(() => {});
    }
  };

  const radiusOptions = [5, 10, 15, 25, 50];
  const [radius, setRadius] = React.useState(10);

  React.useEffect(() => {
    notificationsApi
      .getSettings()
      .then((s) => {
        if (!s) return;
        if (s.lostAlertsRadiusKm) setRadius(s.lostAlertsRadiusKm);
        if (s.nearbyEnabled !== undefined)
          setNotificationPref("nearby", s.nearbyEnabled);
        if (s.matchesEnabled !== undefined)
          setNotificationPref("matches", s.matchesEnabled);
        if (s.sightingsEnabled !== undefined)
          setNotificationPref("sightings", s.sightingsEnabled);
        if (s.emailEnabled !== undefined)
          setNotificationPref("emailDigest", s.emailEnabled);
      })
      .catch(() => {});
  }, []);

  const handleRadiusChange = () => {
    Alert.alert(
      "Radio de alertas",
      "Recibirás alertas de perros perdidos dentro de este radio.",
      radiusOptions.map((km) => ({
        text: `${km} km`,
        onPress: () => {
          setRadius(km);
          notificationsApi
            .updateSettings({ lostAlertsRadiusKm: km })
            .catch(() => {});
        },
      })),
    );
  };

  const handleLogout = () => {
    Alert.alert("Cerrar sesión", "¿Estás seguro?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Cerrar sesión",
        style: "destructive",
        onPress: async () => {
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
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      "Eliminar cuenta",
      "Esta acción es irreversible. Tus perros y reportes serán eliminados.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Eliminar", style: "destructive" },
      ],
    );
  };

  const { c, mode } = useAppTheme();
  const insets = useSafeAreaInsets();
  const soon = () =>
    Alert.alert("Próximamente", "Esta sección está en desarrollo.");

  return (
    <View style={[styles.screen, { backgroundColor: c.paper }]}>
      <TopBar onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 40 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: c.ink }]}
        >
          Ajustes
        </Text>

        <Section label="Cuenta">
          <Row
            icon="account-outline"
            label="Editar perfil"
            sublabel="Nombre, foto, contacto"
            onPress={() => router.push("/profile/edit")}
          />
          <Row
            icon="lock-outline"
            label="Seguridad"
            sublabel="Contraseña, autenticación"
            onPress={soon}
          />
          <Row
            icon="shield-outline"
            label="Privacidad"
            sublabel="Datos compartidos"
            onPress={soon}
            last
          />
        </Section>

        <Section label="Notificaciones">
          <SwitchRow
            label="Alertas cercanas"
            sublabel="Perros perdidos en tu zona"
            value={notifications.nearby}
            onChange={(v) => handleNotifPref("nearby", v)}
          />
          <SwitchRow
            label="Coincidencias"
            sublabel="Posibles matches con tu perro"
            value={notifications.matches}
            onChange={(v) => handleNotifPref("matches", v)}
          />
          <SwitchRow
            label="Avistamientos"
            sublabel="Reportes en tu radio"
            value={notifications.sightings}
            onChange={(v) => handleNotifPref("sightings", v)}
          />
          <SwitchRow
            label="Resumen por email"
            sublabel="Newsletter semanal"
            value={notifications.emailDigest}
            onChange={(v) => handleNotifPref("emailDigest", v)}
            last
          />
        </Section>

        <Section label="Apariencia">
          <Row
            icon="theme-light-dark"
            label="Tema"
            sublabel="Toca para cambiar entre claro y oscuro"
            value={mode === "dark" ? "Oscuro" : "Claro"}
            hideArrow
            onPress={() => setThemeMode(mode === "dark" ? "light" : "dark")}
            last
          />
        </Section>

        <Section label="Ubicación">
          <Row
            icon="map-marker-outline"
            label="Acceso de ubicación"
            value="Activado"
            valueColor={c.safe}
            hideArrow
            onPress={() =>
              Alert.alert(
                "Permisos",
                "Gestiona los permisos en los ajustes del dispositivo.",
              )
            }
          />
          <Row
            icon="map-marker-radius-outline"
            label="Radio de alertas"
            value={`${radius} km`}
            onPress={handleRadiusChange}
            last
          />
        </Section>

        <Section label="Soporte">
          <Row
            icon="help-circle-outline"
            label="Centro de ayuda"
            onPress={() => Alert.alert("Ayuda", "Pronto disponible.")}
          />
          <Row
            icon="email-outline"
            label="Contáctanos"
            sublabel="hola@peanut.app"
            onPress={() => Alert.alert("Contacto", "hola@peanut.app")}
            last
          />
        </Section>

        <Section label="Zona de peligro" danger>
          <Row
            icon="trash-can-outline"
            label="Eliminar cuenta"
            sublabel="Acción irreversible"
            danger
            onPress={handleDeleteAccount}
            last
          />
        </Section>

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

function Section({
  label,
  danger,
  children,
}: {
  label: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  const { c } = useAppTheme();
  return (
    <View style={styles.section}>
      <Mono color={danger ? c.lost : c.trufaDeep}>{label.toUpperCase()}</Mono>
      <View style={[styles.sectionBody, { borderColor: c.rule }]}>
        {children}
      </View>
    </View>
  );
}

function Row({
  icon,
  label,
  sublabel,
  value,
  valueColor,
  onPress,
  danger,
  hideArrow,
  last,
}: {
  icon: IconName;
  label: string;
  sublabel?: string;
  value?: string;
  valueColor?: string;
  onPress: () => void;
  danger?: boolean;
  hideArrow?: boolean;
  last?: boolean;
}) {
  const { c } = useAppTheme();
  const fg = danger ? c.lost : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, value, sublabel].filter(Boolean).join(". ")}
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.row,
        {
          borderColor: c.rule,
          borderBottomWidth: last ? 0 : 1,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
    >
      <MaterialCommunityIcons
        name={icon}
        size={22}
        color={danger ? c.lost : c.inkMuted}
      />
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: fg }]}>{label}</Text>
        {!!sublabel && (
          <Text style={[styles.rowSub, { color: c.inkMuted }]}>{sublabel}</Text>
        )}
      </View>
      {!!value && (
        <Text style={[styles.rowValue, { color: valueColor ?? c.ink }]}>
          {value.toUpperCase()}
        </Text>
      )}
      {!hideArrow && (
        <MaterialCommunityIcons
          name="arrow-right"
          size={18}
          color={c.inkFaint}
        />
      )}
    </Pressable>
  );
}

function SwitchRow({
  label,
  sublabel,
  value,
  onChange,
  last,
}: {
  label: string;
  sublabel: string;
  value: boolean;
  onChange: (v: boolean) => void;
  last?: boolean;
}) {
  const { c } = useAppTheme();
  return (
    <View
      style={[
        styles.row,
        { borderColor: c.rule, borderBottomWidth: last ? 0 : 1 },
      ]}
    >
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, { color: c.ink }]}>{label}</Text>
        <Text style={[styles.rowSub, { color: c.inkMuted }]}>{sublabel}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} label={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 8 },
  title: { fontFamily: fonts.display, fontSize: 40, lineHeight: 46 },
  section: { marginTop: 34, gap: 6 },
  sectionBody: { borderTopWidth: 1, borderBottomWidth: 1 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 68,
    paddingVertical: 12,
  },
  rowText: { flex: 1 },
  rowLabel: { fontFamily: fonts.bodySemiBold, fontSize: 16 },
  rowSub: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  rowValue: { fontFamily: fonts.monoMedium, fontSize: 12, letterSpacing: 1 },
  logout: { marginTop: 36 },
  version: { textAlign: "center", marginTop: 20 },
});
