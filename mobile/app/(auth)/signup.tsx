import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useFormik, FormikProvider } from "formik";
import * as Yup from "yup";
import { Button } from "../../src/components/passport";
import {
  AuthFooterLink,
  AuthScaffold,
  FormikField,
  FormNote,
} from "../../src/components/passport/form";
import { fonts, useAppTheme } from "../../src/theme";
import { haptics } from "../../src/lib/haptics";
import { useAuthStore } from "../../src/store/auth";
import { authApi } from "../../src/api/auth";
import { useTranslation } from "../../src/i18n";

export default function SignupScreen() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const [acceptTerms, setAcceptTerms] = useState(true);
  const { t } = useTranslation();

  const schema = useMemo(
    () =>
      Yup.object({
        name: Yup.string()
          .min(2, t("auth.signup.errorMinName"))
          .required(t("auth.signup.errorRequiredName")),
        email: Yup.string()
          .email(t("auth.signup.errorInvalidEmail"))
          .required(t("auth.signup.errorRequiredEmail")),
        password: Yup.string()
          .min(8, t("auth.signup.errorMinPassword"))
          .required(t("auth.signup.errorRequiredPassword")),
        phone: Yup.string()
          .matches(/^\+?\d{7,15}$/, t("auth.signup.errorInvalidPhone"))
          .required(t("auth.signup.errorRequiredPhone")),
      }),
    [t],
  );

  const formik = useFormik({
    initialValues: {
      name: "",
      email: "",
      password: "",
      phone: "",
    },
    validationSchema: schema,
    onSubmit: async (values, { setStatus, setSubmitting }) => {
      setStatus(null);
      try {
        await authApi.signup({
          name: values.name,
          email: values.email,
          password: values.password,
          phone: values.phone,
        });
        const data = await authApi.login({
          email: values.email,
          password: values.password,
        });
        login(data.user, data.token, data.refreshToken);
        router.replace("/(tabs)");
      } catch (err: any) {
        setStatus(err?.message || t("auth.signup.defaultError"));
      } finally {
        setSubmitting(false);
      }
    },
  });

  const { c } = useAppTheme();

  return (
    <FormikProvider value={formik}>
      <AuthScaffold
        caption="Registro"
        title={t("auth.signup.title")}
        subtitle={t("auth.signup.subtitle")}
        footer={
          <AuthFooterLink
            text={t("auth.signup.footerText")}
            link={t("auth.signup.footerLink")}
            onPress={() => router.replace("/(auth)/login")}
          />
        }
      >
        <FormikField
          name="name"
          label={t("auth.signup.nameLabel")}
          placeholder={t("auth.signup.namePlaceholder")}
          autoCapitalize="words"
          autoComplete="name"
          textContentType="name"
          returnKeyType="next"
        />
        <FormikField
          name="email"
          label={t("auth.signup.emailLabel")}
          placeholder={t("auth.signup.emailPlaceholder")}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          autoCorrect={false}
          returnKeyType="next"
        />
        <FormikField
          name="password"
          label={t("auth.signup.passwordLabel")}
          placeholder={t("auth.signup.passwordPlaceholder")}
          secure
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="next"
        />
        <FormikField
          name="phone"
          label={t("auth.signup.phoneLabel")}
          placeholder={t("auth.signup.phonePlaceholder")}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
        />

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acceptTerms }}
          onPress={() => {
            haptics.selection();
            setAcceptTerms((prev) => !prev);
          }}
          style={styles.terms}
        >
          <View
            style={[
              styles.box,
              {
                borderColor: acceptTerms ? c.action : c.inkFaint,
                backgroundColor: acceptTerms ? c.action : "transparent",
              },
            ]}
          >
            {acceptTerms && (
              <MaterialCommunityIcons
                name="check"
                size={16}
                color={c.onAction}
              />
            )}
          </View>
          <Text style={[styles.termsText, { color: c.inkMuted }]}>
            {t("auth.signup.termsLabel")}
          </Text>
        </Pressable>

        {!!formik.status && <FormNote message={String(formik.status)} />}

        <Button
          label={t("auth.signup.submit")}
          icon="arrow-right"
          onPress={() => formik.handleSubmit()}
          loading={formik.isSubmitting}
          disabled={!formik.isValid || formik.isSubmitting || !acceptTerms}
        />
      </AuthScaffold>
    </FormikProvider>
  );
}

const styles = StyleSheet.create({
  terms: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 44,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  termsText: { flex: 1, fontFamily: fonts.body, fontSize: 15 },
});
