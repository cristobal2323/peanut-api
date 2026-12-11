import React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fonts, useAppTheme } from "../../src/theme";
import { Mono, NavRow, TopBar } from "../../src/components/passport";

export default function IdentifyScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { c } = useAppTheme();

  const pickImageAndSearch = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      router.push({
        pathname: "/scan/match/results",
        params: { imageUri: result.assets[0].uri },
      });
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: c.paper }]}>
      <TopBar title="Identificar perro" onBack={() => router.back()} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.title, { color: c.ink }]}>
          ¿Cómo quieres <Text style={styles.titleItalic}>identificarlo</Text>?
        </Text>

        <View style={[styles.rows, { borderColor: c.rule }]}>
          <NavRow
            icon="line-scan"
            iconColor={c.trufaDeep}
            title="Escanear trufa"
            subtitle="Captura la nariz con la cámara. Mayor precisión: si está registrado, lo identificamos al instante."
            onPress={() => router.push("/scan/nose?fromIdentify=true")}
          />
          <NavRow
            icon="image-outline"
            iconColor={c.found}
            title="Subir imagen"
            subtitle="Elige una foto de tu galería. Buscaremos perros similares por apariencia."
            onPress={pickImageAndSearch}
          />
        </View>

        <Mono color={c.inkFaint} style={styles.tipLabel}>
          ¿CUÁL ELEGIR?
        </Mono>
        <Text style={[styles.tip, { color: c.inkMuted }]}>
          La identificación por trufa es más precisa que por imagen, pero ambos métodos pueden
          ayudar a encontrar al dueño.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16 },
  title: { fontFamily: fonts.displayMedium, fontSize: 36, lineHeight: 40 },
  titleItalic: { fontFamily: fonts.displayItalic },
  rows: { marginTop: 24, borderTopWidth: 1 },
  tipLabel: { marginTop: 26 },
  tip: { fontFamily: fonts.body, fontSize: 14, lineHeight: 21, marginTop: 8 },
});
