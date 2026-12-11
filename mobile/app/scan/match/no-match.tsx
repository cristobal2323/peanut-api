import React, { useEffect } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { fonts, useAppTheme } from "../../../src/theme";
import { haptics } from "../../../src/lib/haptics";
import { Button, NosePrint, Stamp, TopBar } from "../../../src/components/passport";

export default function NoMatchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useAppTheme();

  useEffect(() => {
    haptics.warning();
  }, []);

  return (
    <View style={[styles.screen, { backgroundColor: c.paper }]}>
      <TopBar title="Sin resultado" backIcon="close" onBack={() => router.replace("/(tabs)")} />

      <View style={styles.body}>
        <View style={styles.print}>
          <Svg width={220} height={220} viewBox="0 0 200 200" style={StyleSheet.absoluteFill}>
            <Circle cx={100} cy={100} r={92} stroke={c.rule} strokeWidth={2} strokeDasharray={[3, 7]} fill="none" />
          </Svg>
          <NosePrint seed={11} rings={8} size={150} color={c.inkFaint} />
        </View>
        <View style={styles.stamp}>
          <Stamp label="Sin registro" color={c.inkMuted} delay={700} />
        </View>
        <Text style={[styles.title, { color: c.ink }]}>
          No encontramos <Text style={styles.titleItalic}>coincidencias</Text>
        </Text>
        <Text style={[styles.subtitle, { color: c.inkMuted }]}>
          Este perro no parece estar registrado en Trufa ID
        </Text>
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + 20 }]}>
        <Button
          label="Reportar como encontrado"
          icon="paw"
          variant="accent"
          onPress={() => router.replace("/found-dog")}
        />
        <Button
          label="Volver a intentar"
          icon="refresh"
          variant="outline"
          onPress={() => router.replace("/scan/identify")}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace("/(tabs)")}
          hitSlop={10}
          style={styles.ghost}
        >
          <Text style={[styles.ghostText, { color: c.inkMuted }]}>Ir al inicio</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  print: { width: 220, height: 220, alignItems: "center", justifyContent: "center" },
  stamp: { marginTop: 20, marginBottom: 14 },
  title: { fontFamily: fonts.displayMedium, fontSize: 32, lineHeight: 36, textAlign: "center" },
  titleItalic: { fontFamily: fonts.displayItalic },
  subtitle: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, textAlign: "center", marginTop: 8 },
  actions: { paddingHorizontal: 20, gap: 12 },
  ghost: { alignSelf: "center", paddingVertical: 8 },
  ghostText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
});
