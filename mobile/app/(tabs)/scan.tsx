import React, { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { setStatusBarStyle } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, useAppTheme } from "../../src/theme";
import { Mono, NavRow, NosePrint } from "../../src/components/passport";

export default function ScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c, mode } = useAppTheme();
  const [visit, setVisit] = useState(0);
  const ink = mode === "dark" ? "#0C0A08" : c.panel;

  // Ink screen: light status bar while focused, and the print redraws on each visit.
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle("light");
      setVisit((v) => v + 1);
      return () => setStatusBarStyle(mode === "dark" ? "light" : "dark");
    }, [mode])
  );

  return (
    <View style={[styles.screen, { backgroundColor: ink }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 18 }]}
        showsVerticalScrollIndicator={false}
      >
        <Mono color={c.onPanelMuted}>ESCANEAR</Mono>

        <View style={styles.print}>
          <NosePrint seed={3} rings={11} size={230} color={c.trufa} drawKey={visit} />
        </View>

        <Text style={[styles.title, { color: c.onPanel }]}>
          Cada trufa es <Text style={[styles.titleItalic, { color: c.trufa }]}>única</Text>
        </Text>
        <Text style={[styles.body, { color: c.onPanelMuted }]}>
          Identifica o encuentra perros con tecnología biométrica.
        </Text>

        <View style={[styles.rows, { borderColor: c.panelRule }]}>
          <NavRow
            onInk
            icon="magnify-scan"
            title="Identificar perro"
            subtitle="Escanea la trufa o sube una foto"
            onPress={() => router.push("/scan/identify")}
          />
          <NavRow
            onInk
            icon="paw"
            title="Encontrar perro"
            subtitle="Reporta un perro que encontraste en la calle"
            onPress={() => router.push("/found-dog")}
          />
        </View>

        <Mono color={c.onPanelMuted} style={styles.tipLabel}>
          ¿SABÍAS QUE?
        </Mono>
        <Text style={[styles.tip, { color: c.onPanelMuted }]}>
          El patrón de la nariz no cambia con el tiempo, a diferencia del pelaje o la edad. Es
          como una huella digital única para cada perro.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  print: { alignItems: "center", marginTop: 12, marginBottom: 8 },
  title: { fontFamily: fonts.displayMedium, fontSize: 40, lineHeight: 44 },
  titleItalic: { fontFamily: fonts.displayItalic },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, marginTop: 10 },
  rows: { marginTop: 26, borderTopWidth: 1 },
  tipLabel: { marginTop: 26 },
  tip: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, marginTop: 8 },
});
