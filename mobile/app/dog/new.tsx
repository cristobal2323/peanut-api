import React, { useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import Animated, {
  FadeInRight,
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
} from "react-native-reanimated";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Mono } from "../../src/components/passport";
import {
  Check,
  Field,
  FormScaffold,
  PhotoSlot,
  Segmented,
} from "../../src/components/passport/form";
import {
  SearchableSelect,
  SelectOption,
} from "../../src/components/SearchableSelect";
import { DatePickerField } from "../../src/components/DatePickerField";
import { fonts, springs, useAppTheme } from "../../src/theme";
import { dogsApi, CreateDogPayload } from "../../src/api/dogs";
import { breedsApi } from "../../src/api/breeds";
import { colorsApi } from "../../src/api/colors";
import { queryKeys } from "../../src/lib/queryClient";
import { uploadDogPhoto } from "../../src/lib/supabase";
import { useAuthStore } from "../../src/store/auth";
import { useTranslation } from "../../src/i18n";

type DogForm = {
  photo?: string;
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

const initialForm: DogForm = {
  name: "",
  mixedBreed: false,
  sex: "male",
  size: "medium",
  notes: "",
  hasMicrochip: false,
  microchip: "",
  passportId: "",
};

const TOTAL_STEPS = 2;

const StepBar = ({ active }: { active: boolean }) => {
  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => ({
    flex: reduced
      ? active
        ? 3
        : 1
      : withSpring(active ? 3 : 1, springs.snappy),
  }));
  return (
    <Animated.View
      style={[
        styles.stepBar,
        { backgroundColor: active ? c.trufa : c.rule },
        style,
      ]}
    />
  );
};

export default function NewDogScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { t } = useTranslation();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<DogForm>(initialForm);
  const [submitting, setSubmitting] = useState(false);

  const update = <K extends keyof DogForm>(key: K, value: DogForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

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

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (!result.canceled) update("photo", result.assets[0].uri);
  };

  const canContinue = (() => {
    if (step === 1) {
      const breedOk = form.mixedBreed || !!form.breedId;
      return !!form.name.trim() && !!form.birthDate && breedOk;
    }
    if (step === 2) return !!form.size;
    return false;
  })();

  const submit = async () => {
    if (!user?.id) {
      Alert.alert(t("dogs.form.saveErrorTitle"), t("dogs.form.sessionError"));
      return;
    }
    setSubmitting(true);
    try {
      let photoUrl: string | undefined;
      if (form.photo) {
        try {
          photoUrl = await uploadDogPhoto(form.photo, user.id);
        } catch (e: any) {
          console.warn("Photo upload failed", e);
          Alert.alert(
            t("dogs.form.photoUploadErrorTitle"),
            t("dogs.form.photoUploadErrorBody"),
          );
        }
      }

      const payload: CreateDogPayload = {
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

      const saved = await dogsApi.create(payload);
      qc.invalidateQueries({ queryKey: queryKeys.dogs });
      router.replace({
        pathname: "/scan/nose",
        params: { dogId: saved.id, fromRegister: "1" },
      });
    } catch (e: any) {
      Alert.alert(
        t("dogs.form.saveErrorTitle"),
        e?.message ?? t("dogs.form.saveErrorDefault"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const goNext = async () => {
    if (step < TOTAL_STEPS) {
      setStep((s) => s + 1);
      return;
    }
    await submit();
  };

  const goBack = () => {
    if (step > 1) setStep((s) => s - 1);
    else router.back();
  };

  const { c } = useAppTheme();
  const reduced = useReducedMotion();
  const entering = reduced ? undefined : FadeInRight.springify().damping(20);

  return (
    <FormScaffold
      caption={t("dogs.form.title")}
      title={t(step === 1 ? "dogs.form.step1Title" : "dogs.form.step2Title")}
      subtitle={t(step === 1 ? "dogs.form.step1Sub" : "dogs.form.step2Sub")}
      onBack={goBack}
      modal
      backIcon={step === 1 ? "close" : "arrow-left"}
      top={
        <View style={styles.progress}>
          <View style={styles.stepBars}>
            <StepBar active={step === 1} />
            <StepBar active={step === 2} />
          </View>
          <Mono color={c.inkMuted}>
            {t("dogs.form.stepLabel")
              .replace("{current}", String(step))
              .replace("{total}", String(TOTAL_STEPS))
              .toUpperCase()}
          </Mono>
        </View>
      }
      footer={
        <>
          {step > 1 && (
            <Button
              label={t("dogs.form.back")}
              variant="outline"
              onPress={goBack}
            />
          )}
          <Button
            label={
              step < TOTAL_STEPS
                ? t("dogs.form.continue")
                : submitting
                  ? t("dogs.form.submitting")
                  : t("dogs.form.submit")
            }
            icon={step < TOTAL_STEPS ? "arrow-right" : "line-scan"}
            onPress={goNext}
            loading={submitting}
            disabled={!canContinue || submitting}
            style={{ flex: 1 }}
          />
        </>
      }
    >
      {step === 1 && (
        <Animated.View key="step-1" entering={entering} style={styles.step}>
          <PhotoSlot
            uri={form.photo}
            onPress={pickPhoto}
            hint={t("dogs.form.photoLabel")}
          />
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
            required={!form.mixedBreed}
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
          <Segmented
            label={t("dogs.form.sexLabel")}
            required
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
          <DatePickerField
            label={t("dogs.form.birthDateLabel")}
            required
            placeholder={t("dogs.form.birthDatePlaceholder")}
            value={form.birthDate}
            onChange={(d) => update("birthDate", d)}
            cancelLabel={t("dogs.form.birthDateCancel")}
            confirmLabel={t("dogs.form.birthDateConfirm")}
            maximumDate={new Date()}
          />
        </Animated.View>
      )}

      {step === 2 && (
        <Animated.View key="step-2" entering={entering} style={styles.step}>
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
            required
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
          <View style={[styles.next, { backgroundColor: c.panel }]}>
            <MaterialCommunityIcons
              name="line-scan"
              size={24}
              color={c.trufa}
            />
            <View style={styles.nextText}>
              <Text style={[styles.nextTitle, { color: c.onPanel }]}>
                {t("dogs.form.infoNextTitle")}
              </Text>
              <Text style={[styles.nextBody, { color: c.onPanelMuted }]}>
                {t("dogs.form.infoNextBody")}
              </Text>
            </View>
          </View>
        </Animated.View>
      )}
    </FormScaffold>
  );
}

const styles = StyleSheet.create({
  progress: { gap: 10, marginBottom: 22 },
  stepBars: { flexDirection: "row", gap: 6 },
  stepBar: { height: 4, borderRadius: 2 },
  step: { gap: 20 },
  group: {
    borderTopWidth: 1,
    borderBottomWidth: 1,
    paddingVertical: 10,
    gap: 12,
  },
  next: {
    flexDirection: "row",
    gap: 14,
    padding: 18,
    borderRadius: 22,
  },
  nextText: { flex: 1, gap: 4 },
  nextTitle: { fontFamily: fonts.heading, fontSize: 16 },
  nextBody: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
});
