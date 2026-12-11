import React, { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Animated, { FadeInDown, useReducedMotion } from "react-native-reanimated";
import { fonts, useAppTheme } from "../../src/theme";
import { haptics } from "../../src/lib/haptics";
import { Button, NosePrint, Stamp, type IconName } from "../../src/components/passport";

export default function ConfirmationScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useAppTheme();
  const reduced = useReducedMotion();

  useEffect(() => {
    haptics.success();
  }, []);

  const enter = (i: number) =>
    reduced ? undefined : FadeInDown.delay(500 + i * 90).springify().damping(20).stiffness(170);

  return (
    <View style={[styles.screen, { backgroundColor: c.paper, paddingTop: insets.top + 40 }]}>
      <View style={styles.content}>
        <View style={styles.print}>
          <NosePrint seed={7} rings={9} size={190} color={c.trufaDeep} />
        </View>
        <View style={styles.stamp}>
          <Stamp label="Registrada" color={c.safe} delay={900} />
        </View>

        <Animated.View entering={enter(0)}>
          <Text style={[styles.title, { color: c.ink }]}>
            ¡Trufa <Text style={styles.titleItalic}>registrada</Text>!
          </Text>
          <Text style={[styles.subtitle, { color: c.inkMuted }]}>
            La huella biométrica de tu perro está protegida y lista para usarse.
          </Text>
        </Animated.View>

        <Animated.View entering={enter(1)} style={[styles.rows, { borderColor: c.rule }]}>
          <Row icon="shield-check-outline" color={c.safe} title="Seguridad biométrica activa">
            Tu perro ahora tiene un identificador único e irrepetible.
          </Row>
          <Row icon="map-marker-outline" color={c.found} title="Comunidad alerta">
            Si lo encuentran, podrán identificarlo en segundos con Trufa ID.
          </Row>
        </Animated.View>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + 20 }]}>
        <Button label="Ir al inicio" onPress={() => router.replace("/(tabs)")} />
        <Button
          label="Registrar otro perro"
          variant="outline"
          onPress={() => router.replace("/dog/new")}
        />
      </View>
    </View>
  );
}

function Row({
  icon,
  color,
  title,
  children,
}: {
  icon: IconName;
  color: string;
  title: string;
  children: string;
}) {
  const { c } = useAppTheme();
  return (
    <View style={[styles.row, { borderColor: c.rule }]}>
      <MaterialCommunityIcons name={icon} size={24} color={color} />
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: c.ink }]}>{title}</Text>
        <Text style={[styles.rowBody, { color: c.inkMuted }]}>{children}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 20 },
  print: { alignItems: "center" },
  stamp: { flexDirection: "row", justifyContent: "center", marginTop: 4, marginBottom: 18 },
  title: { fontFamily: fonts.displayMedium, fontSize: 36, lineHeight: 40, textAlign: "center" },
  titleItalic: { fontFamily: fonts.displayItalic },
  subtitle: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, textAlign: "center", marginTop: 8 },
  rows: { marginTop: 28, borderTopWidth: 1 },
  row: { flexDirection: "row", gap: 14, paddingVertical: 16, borderBottomWidth: 1 },
  rowText: { flex: 1 },
  rowTitle: { fontFamily: fonts.heading, fontSize: 16 },
  rowBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, marginTop: 2 },
  footer: { paddingHorizontal: 20, gap: 12 },
});
