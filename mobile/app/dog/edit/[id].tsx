import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, TopBar } from "../../../src/components/passport";
import {
  Check,
  Field,
  FormScaffold,
  PhotoSlot,
  Segmented,
} from "../../../src/components/passport/form";
import { DatePickerField } from "../../../src/components/DatePickerField";
import {
  SearchableSelect,
  SelectOption,
} from "../../../src/components/SearchableSelect";
import { useAppTheme } from "../../../src/theme";
import { dogsApi, UpdateDogPayload } from "../../../src/api/dogs";
import { breedsApi } from "../../../src/api/breeds";
import { colorsApi } from "../../../src/api/colors";
import { queryKeys } from "../../../src/lib/queryClient";
import { uploadDogPhoto } from "../../../src/lib/supabase";
import { useAuthStore } from "../../../src/store/auth";
import { usePreferencesStore } from "../../../src/store/preferences";
import { useTranslation } from "../../../src/i18n";

type EditForm = {
  photo?: string;
  photoRemote?: string;
  photoDirty: boolean;
  name: string;
  breedId?: string;
  breedLabel?: string;
  mixedBreed: boolean;
  sex: "male" | "female";
  birthDate?: Date;
  colorId?: string;
  colorLabel?: string;
  size: "small" | "medium" | "large";
  notes: string;
  hasMicrochip: boolean;
  microchip: string;
  passportId: string;
};

export default function EditDogScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const locale = usePreferencesStore((s) => s.locale);
  const { t } = useTranslation();

  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<EditForm | null>(null);

  const { data: dog, isLoading } = useQuery({
    queryKey: queryKeys.dog(id),
    queryFn: () => dogsApi.getById(id),
  });

  const { data: breedsData, isLoading: breedsLoading } = useQuery({
    queryKey: queryKeys.breeds(),
    queryFn: () => breedsApi.list(),
    staleTime: 1000 * 60 * 60,
  });
  const { data: colorsData, isLoading: colorsLoading } = useQuery({
    queryKey: queryKeys.colors(),
    queryFn: () => colorsApi.list(),
    staleTime: 1000 * 60 * 60,
  });

  const breedOptions: SelectOption[] = useMemo(
    () => (breedsData ?? []).map((b) => ({ id: b.id, label: b.name })),
    [breedsData],
  );
  const colorOptions: SelectOption[] = useMemo(
    () => (colorsData ?? []).map((c) => ({ id: c.id, label: c.name })),
    [colorsData],
  );

  useEffect(() => {
    if (!dog) return;
    setForm({
      photo: dog.photoUrl ?? undefined,
      photoRemote: dog.photoUrl ?? undefined,
      photoDirty: false,
      name: dog.name,
      breedId: dog.breed?.id ?? dog.breedId ?? undefined,
      breedLabel: dog.breed
        ? locale === "en"
          ? dog.breed.nameEn
          : dog.breed.nameEs
        : undefined,
      mixedBreed: dog.mixedBreed,
      sex: dog.sex === "FEMALE" ? "female" : "male",
      birthDate: dog.birthDate ? new Date(dog.birthDate) : undefined,
      colorId: dog.color?.id ?? dog.colorId ?? undefined,
      colorLabel: dog.color
        ? locale === "en"
          ? dog.color.nameEn
          : dog.color.nameEs
        : undefined,
      size:
        dog.size === "SMALL"
          ? "small"
          : dog.size === "LARGE"
            ? "large"
            : "medium",
      notes: dog.notes ?? "",
      hasMicrochip: !!dog.microchip,
      microchip: dog.microchip ?? "",
      passportId: dog.passportId ?? "",
    });
  }, [dog, locale]);

  const update = <K extends keyof EditForm>(key: K, value: EditForm[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!result.canceled && form) {
      update("photo", result.assets[0].uri);
      update("photoDirty", true);
    }
  };

  const save = async () => {
    if (!form) return;
    if (!form.name.trim()) {
      Alert.alert("Faltan datos", "El nombre es obligatorio");
      return;
    }
    if (!user?.id) {
      Alert.alert("Sesión", "Debes iniciar sesión");
      return;
    }
    setSaving(true);
    try {
      let photoUrl = form.photoRemote;
      if (form.photoDirty && form.photo) {
        try {
          photoUrl = await uploadDogPhoto(form.photo, user.id);
        } catch (e) {
          console.warn("Photo upload failed", e);
          Alert.alert(
            t("dogs.form.photoUploadErrorTitle"),
            t("dogs.form.photoUploadErrorBody"),
          );
        }
      }

      const payload: UpdateDogPayload = {
        name: form.name.trim(),
        breedId: form.breedId,
        mixedBreed: form.mixedBreed,
        birthDate: form.birthDate
          ? form.birthDate.toISOString().slice(0, 10)
          : undefined,
        sex: form.sex === "male" ? "MALE" : "FEMALE",
        colorId: form.colorId,
        size:
          form.size === "small"
            ? "SMALL"
            : form.size === "large"
              ? "LARGE"
              : "MEDIUM",
        microchip: form.hasMicrochip
          ? form.microchip.trim() || undefined
          : undefined,
        passportId: form.passportId.trim() || undefined,
        notes: form.notes.trim() || undefined,
        photoUrl,
      };

      await dogsApi.update(id, payload);
      qc.invalidateQueries({ queryKey: queryKeys.dog(id) });
      qc.invalidateQueries({ queryKey: queryKeys.dogs });
      router.back();
    } catch (e: any) {
      Alert.alert(
        t("dogs.form.saveErrorTitle"),
        e?.message ?? t("dogs.form.saveErrorDefault"),
      );
    } finally {
      setSaving(false);
    }
  };

  const { c } = useAppTheme();

  if (isLoading || !form) {
    return (
      <View style={[styles.loading, { backgroundColor: c.paper }]}>
        <TopBar title="Editar perro" onBack={() => router.back()} />
        <View style={styles.loadingBody}>
          <ActivityIndicator color={c.trufa} accessibilityLabel="Cargando" />
        </View>
      </View>
    );
  }

  return (
    <FormScaffold
      caption="Pasaporte"
      title="Editar perro"
      onBack={() => router.back()}
      footer={
        <Button
          label={saving ? t("dogs.form.submitting") : "Guardar cambios"}
          icon="check"
          onPress={save}
          loading={saving}
          style={{ flex: 1 }}
        />
      }
    >
      <PhotoSlot uri={form.photo} onPress={pickPhoto} hint="Cambiar foto" />
      <Field
        label={t("dogs.form.nameLabel")}
        required
        placeholder={t("dogs.form.namePlaceholder")}
        autoCapitalize="words"
        value={form.name}
        onChangeText={(v) => update("name", v)}
      />
      <SearchableSelect
        label={t("dogs.form.breedLabel")}
        placeholder={t("dogs.form.breedPlaceholder")}
        searchPlaceholder={t("dogs.form.breedSearchPlaceholder")}
        emptyLabel={t("dogs.form.emptySearch")}
        value={form.breedId}
        valueLabel={form.breedLabel}
        options={breedOptions}
        loading={breedsLoading}
        onChange={(id, opt) => {
          update("breedId", id);
          update("breedLabel", opt.label);
        }}
      />
      <Check
        label={t("dogs.form.mixedBreedLabel")}
        checked={form.mixedBreed}
        onChange={(v) => update("mixedBreed", v)}
      />
      <DatePickerField
        label={t("dogs.form.birthDateLabel")}
        placeholder={t("dogs.form.birthDatePlaceholder")}
        value={form.birthDate}
        onChange={(d) => update("birthDate", d)}
        cancelLabel={t("dogs.form.birthDateCancel")}
        confirmLabel={t("dogs.form.birthDateConfirm")}
        maximumDate={new Date()}
      />
      <Segmented
        label={t("dogs.form.sexLabel")}
        value={form.sex}
        options={[
          {
            label: t("dogs.form.sexMale"),
            value: "male",
            icon: "gender-male",
          },
          {
            label: t("dogs.form.sexFemale"),
            value: "female",
            icon: "gender-female",
          },
        ]}
        onChange={(v) => update("sex", v)}
      />
      <SearchableSelect
        label={t("dogs.form.colorLabel")}
        placeholder={t("dogs.form.colorPlaceholder")}
        searchPlaceholder={t("dogs.form.colorSearchPlaceholder")}
        emptyLabel={t("dogs.form.emptySearch")}
        value={form.colorId}
        valueLabel={form.colorLabel}
        options={colorOptions}
        loading={colorsLoading}
        onChange={(id, opt) => {
          update("colorId", id);
          update("colorLabel", opt.label);
        }}
      />
      <Segmented
        label={t("dogs.form.sizeLabel")}
        value={form.size}
        options={[
          { label: t("dogs.form.sizeSmall"), value: "small" },
          { label: t("dogs.form.sizeMedium"), value: "medium" },
          { label: t("dogs.form.sizeLarge"), value: "large" },
        ]}
        onChange={(v) => update("size", v)}
      />
      <Field
        label={t("dogs.form.notesLabel")}
        placeholder={t("dogs.form.notesPlaceholder")}
        multiline
        autoCapitalize="sentences"
        value={form.notes}
        onChangeText={(v) => update("notes", v)}
      />
      <Field
        label={t("dogs.form.passportLabel")}
        icon="passport"
        placeholder={t("dogs.form.passportPlaceholder")}
        autoCapitalize="characters"
        autoCorrect={false}
        value={form.passportId}
        onChangeText={(v) => update("passportId", v)}
      />
      <View style={[styles.group, { borderColor: c.rule }]}>
        <Check
          label={t("dogs.form.microchipLabel")}
          checked={form.hasMicrochip}
          onChange={(v) => update("hasMicrochip", v)}
        />
        {form.hasMicrochip && (
          <Field
            label="Microchip"
            placeholder={t("dogs.form.microchipPlaceholder")}
            keyboardType="number-pad"
            value={form.microchip}
            onChangeText={(v) => update("microchip", v)}
          />
        )}
      </View>
    </FormScaffold>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1 },
  loadingBody: { flex: 1, alignItems: "center", justifyContent: "center" },
  group: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    paddingVertical: 10,
    gap: 12,
  },
});
