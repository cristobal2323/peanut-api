import React, { useState } from "react";
import { Alert } from "react-native";
import { useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { Button } from "../../src/components/passport";
import {
  Field,
  FormScaffold,
  PhotoSlot,
} from "../../src/components/passport/form";
import { useAuthStore } from "../../src/store/auth";
import { api } from "../../src/api/mockApi";

export default function EditProfileScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const [form, setForm] = useState({
    name: user?.name ?? "",
    email: user?.email ?? "",
    phone: user?.phone ?? "",
    city: user?.city ?? "",
    country: user?.country ?? "",
    avatarUrl: user?.avatarUrl ?? "",
  });
  const [saving, setSaving] = useState(false);

  const update = (k: keyof typeof form, v: string) =>
    setForm((f) => ({ ...f, [k]: v }));

  const pickAvatar = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!result.canceled) update("avatarUrl", result.assets[0].uri);
  };

  const save = async () => {
    if (!form.name.trim() || !form.email.trim()) {
      Alert.alert("Faltan datos", "Nombre y email son obligatorios.");
      return;
    }
    setSaving(true);
    try {
      const updated = await api.updateUserProfile({ ...user, ...form });
      setUser({ ...(user as any), ...updated });
      router.back();
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "No pudimos guardar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormScaffold
      caption="Perfil"
      title="Editar perfil"
      onBack={() => router.back()}
      footer={
        <Button
          label={saving ? "Guardando..." : "Guardar cambios"}
          icon="check"
          onPress={save}
          loading={saving}
          style={{ flex: 1 }}
        />
      }
    >
      <PhotoSlot
        shape="circle"
        uri={form.avatarUrl || undefined}
        onPress={pickAvatar}
        hint="Toca para cambiar tu foto"
      />
      <Field
        label="Nombre completo"
        required
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        value={form.name}
        onChangeText={(v) => update("name", v)}
      />
      <Field
        label="Email"
        required
        icon="email-outline"
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        autoCorrect={false}
        value={form.email}
        onChangeText={(v) => update("email", v)}
      />
      <Field
        label="Teléfono"
        icon="phone-outline"
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        value={form.phone}
        onChangeText={(v) => update("phone", v)}
      />
      <Field
        label="Ciudad"
        autoCapitalize="words"
        textContentType="addressCity"
        value={form.city}
        onChangeText={(v) => update("city", v)}
      />
      <Field
        label="País"
        autoCapitalize="words"
        textContentType="countryName"
        value={form.country}
        onChangeText={(v) => update("country", v)}
      />
    </FormScaffold>
  );
}
