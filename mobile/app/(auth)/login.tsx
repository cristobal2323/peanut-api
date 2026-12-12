import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { useRouter } from "expo-router";
import { useMutation } from "@tanstack/react-query";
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
import { useAuthStore } from "../../src/store/auth";
import { authApi } from "../../src/api/auth";
import { useTranslation } from "../../src/i18n";

export default function LoginScreen() {
  const router = useRouter();
  const login = useAuthStore((state) => state.login);
  const { t } = useTranslation();

  const mutation = useMutation({
    mutationFn: authApi.login,
    onSuccess: (data) => {
      login(data.user, data.token);
      router.replace("/(tabs)");
    },
    onError: () => {},
  });

  const validationSchema = useMemo(
    () =>
      Yup.object({
        email: Yup.string()
          .email(t("auth.login.errorInvalidEmail"))
          .required(t("auth.login.errorRequiredEmail")),
        password: Yup.string().required(t("auth.login.errorRequiredPassword")),
      }),
    [t],
  );

  const formik = useFormik({
    initialValues: { email: "cri.maturana@gmail.com", password: "2da4104a" },
    validationSchema,
    onSubmit: async (values, { setStatus, setSubmitting }) => {
      setStatus(null);
      try {
        const data = await mutation.mutateAsync(values);
        login(data.user, data.token, data.refreshToken);
        router.replace("/(tabs)");
      } catch (err: any) {
        setStatus(err?.message || t("auth.login.defaultError"));
      } finally {
        setSubmitting(false);
      }
    },
  });

  const { c } = useAppTheme();

  return (
    <FormikProvider value={formik}>
      <AuthScaffold
        caption="Acceso"
        title={t("auth.login.title")}
        subtitle={t("auth.login.subtitle")}
        footer={
          <AuthFooterLink
            text={t("auth.login.footerText")}
            link={t("auth.login.footerLink")}
            onPress={() => router.push("/(auth)/signup")}
          />
        }
      >
        <FormikField
          name="email"
          label={t("auth.login.emailLabel")}
          placeholder={t("auth.login.emailPlaceholder")}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="username"
          autoCorrect={false}
          returnKeyType="next"
        />
        <FormikField
          name="password"
          label={t("auth.login.passwordLabel")}
          placeholder={t("auth.login.passwordPlaceholder")}
          secure
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => formik.handleSubmit()}
        />
        <Pressable
          accessibilityRole="link"
          hitSlop={12}
          onPress={() => router.push("/(auth)/recover")}
          style={styles.forgot}
        >
          <Text style={[styles.forgotText, { color: c.trufaDeep }]}>
            {t("auth.login.forgot")}
          </Text>
        </Pressable>

        {!!formik.status && <FormNote message={String(formik.status)} />}

        <Button
          label={t("auth.login.submit")}
          icon="arrow-right"
          onPress={() => formik.handleSubmit()}
          loading={formik.isSubmitting}
          disabled={!formik.isValid || formik.isSubmitting}
        />
      </AuthScaffold>
    </FormikProvider>
  );
}

const styles = StyleSheet.create({
  forgot: { alignSelf: "flex-end", marginTop: -6 },
  forgotText: { fontFamily: fonts.bodySemiBold, fontSize: 14 },
});
