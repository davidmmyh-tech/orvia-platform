import { AuthLayout } from "@orvia/ui/app/auth-layout";
import { FormError, TextField } from "@orvia/ui/app/form-field";
import { Button } from "@orvia/ui/ui/button";
import { useT } from "@/lib/i18n";
import { AuthFooterLink } from "../../shared/auth-links";
import { useForgotPassword } from "./use-forgot-password";

/** UI only; see useForgotPassword. */
export function ForgotPasswordPage() {
  const { t } = useT();
  const { form, submit, pending, sentTo } = useForgotPassword();

  return (
    <AuthLayout
      brandName={t("app.name")}
      title={t("auth.forgot.title")}
      description={sentTo ? undefined : t("auth.forgot.intro")}
    >
      <div className="space-y-4">
        {sentTo ? (
          <p role="status">{t("auth.forgot.sent", { email: sentTo })}</p>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={form.formState.errors.root} />
            <TextField
              id="email"
              label={t("auth.field.email")}
              error={form.formState.errors.email}
              type="email"
              autoComplete="email"
              dir="ltr"
              {...form.register("email")}
            />
            <Button type="submit" className="w-full" loading={pending}>
              {pending ? t("auth.forgot.submitting") : t("auth.forgot.submit")}
            </Button>
          </form>
        )}
        <AuthFooterLink question={t("auth.signIn.lostEmail")} to="/recover-account">
          {t("auth.signIn.recoverLink")}
        </AuthFooterLink>
        <AuthFooterLink to="/sign-in">{t("auth.forgot.back")}</AuthFooterLink>
      </div>
    </AuthLayout>
  );
}
