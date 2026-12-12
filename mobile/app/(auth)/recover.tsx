import React, { useMemo } from "react";
import { useRouter } from "expo-router";
import { useFormik, FormikProvider } from "formik";
import * as Yup from "yup";
import { Button } from "../../src/components/passport";
import {
  AuthFooterLink,
  AuthScaffold,
  FormikField,
  FormNote,
} from "../../src/components/passport/form";
import { authApi } from "../../src/api/auth";
import { useTranslation } from "../../src/i18n";

type StatusMessage = { type: "success" | "error"; message: string } | null;

export default function RecoverScreen() {
  const { t } = useTranslation();

  const schema = useMemo(
    () =>
      Yup.object({
        email: Yup.string()
          .email(t("auth.recover.errorInvalidEmail"))
          .required(t("auth.recover.errorRequiredEmail")),
      }),
    [t],
  );

  const formik = useFormik({
    initialValues: { email: "" },
    validationSchema: schema,
    onSubmit: async (values, { setStatus, setSubmitting }) => {
      setStatus(null);
      try {
        await authApi.recoverPassword(values.email);
        setStatus({
          type: "success",
          message: t("auth.recover.success"),
        } as StatusMessage);
      } catch (err: any) {
        setStatus({
          type: "error",
          message: err?.message || t("auth.recover.error"),
        } as StatusMessage);
      } finally {
        setSubmitting(false);
      }
    },
  });

  const status = formik.status as StatusMessage;

  const router = useRouter();
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/(auth)/login");

  return (
    <FormikProvider value={formik}>
      <AuthScaffold
        caption="Recuperar acceso"
        title={t("auth.recover.title")}
        subtitle={t("auth.recover.subtitle")}
        onBack={goBack}
        footer={
          <AuthFooterLink
            text={t("auth.recover.footerText")}
            link={t("auth.recover.footerLink")}
            onPress={goBack}
          />
        }
      >
        <FormikField
          name="email"
          label={t("auth.recover.emailLabel")}
          placeholder={t("auth.recover.emailPlaceholder")}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          autoCorrect={false}
          returnKeyType="send"
          onSubmitEditing={() => formik.handleSubmit()}
        />

        {status && <FormNote message={status.message} tone={status.type} />}

        <Button
          label={t("auth.recover.submit")}
          icon="email-fast-outline"
          onPress={() => formik.handleSubmit()}
          loading={formik.isSubmitting}
          disabled={!formik.isValid || formik.isSubmitting}
        />
      </AuthScaffold>
    </FormikProvider>
  );
}
