import { AuthLayout } from "@orvia/ui/app/auth-layout";
import { FormError, TextField } from "@orvia/ui/app/form-field";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { useT } from "@/lib/i18n";
import { AuthFooterLink } from "../../shared/auth-links";
import { useResetPassword } from "./use-reset-password";

/** UI only; see useResetPassword. */
export function ResetPasswordPage({ onDone }: { onDone: () => void }) {
  const { t } = useT();
  const { form, submit, pending, missingToken, linkRefused } = useResetPassword({ onDone });
  const { errors } = form.formState;

  if (missingToken || linkRefused) {
    return (
      <AuthLayout brandName={t("app.name")} title={t("auth.reset.title")}>
        <div className="space-y-4">
          <Alert variant="destructive">
            <AlertDescription>
              {missingToken ? t("auth.noToken") : t("auth.reset.failed")}
            </AlertDescription>
          </Alert>
          <AuthFooterLink to="/forgot-password">{t("auth.reset.again")}</AuthFooterLink>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      brandName={t("app.name")}
      title={t("auth.reset.title")}
      description={t("auth.reset.intro")}
    >
      <form className="space-y-4" onSubmit={submit} noValidate>
        <FormError error={errors.root} />
        <TextField
          id="password"
          label={t("auth.field.newPassword")}
          hint={t("auth.field.passwordHint")}
          error={errors.password}
          type="password"
          autoComplete="new-password"
          dir="ltr"
          {...form.register("password")}
        />
        <TextField
          id="confirm"
          label={t("auth.field.confirmPassword")}
          error={errors.confirm}
          type="password"
          autoComplete="new-password"
          dir="ltr"
          {...form.register("confirm")}
        />
        <Button type="submit" className="w-full" loading={pending}>
          {pending ? t("auth.reset.submitting") : t("auth.reset.submit")}
        </Button>
      </form>
    </AuthLayout>
  );
}
