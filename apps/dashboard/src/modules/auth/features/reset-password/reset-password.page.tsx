import { FormError, PasswordField } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import { AuthPage } from "../../shared/auth-page";
import { AuthFooterLink } from "../../shared/auth-links";
import { useResetPassword } from "./use-reset-password";

/** UI only; see useResetPassword. */
export function ResetPasswordPage({ onDone, chosen }: { onDone: () => void; chosen?: ChosenPlan }) {
  const { t } = useT();
  const { form, submit, pending, missingToken, linkRefused } = useResetPassword({ onDone });
  const { errors } = form.formState;

  if (missingToken || linkRefused) {
    return (
      <AuthPage title={t("auth.reset.title")}>
        <div className="space-y-4">
          <Alert variant="destructive">
            <AlertDescription>
              {missingToken ? t("auth.noToken") : t("auth.reset.failed")}
            </AlertDescription>
          </Alert>
          <AuthFooterLink to="/forgot-password" chosen={chosen}>{t("auth.reset.again")}</AuthFooterLink>
        </div>
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title={t("auth.reset.title")}
      description={t("auth.reset.intro")}
    >
      <form className="space-y-4" onSubmit={submit} noValidate>
        <FormError error={errors.root} />
        <PasswordField
          id="password"
          label={t("auth.field.newPassword")}
          hint={t("auth.field.passwordHint")}
          error={errors.password}
          autoComplete="new-password"
          dir="ltr"
          {...form.register("password")}
        />
        <PasswordField
          id="confirm"
          label={t("auth.field.confirmPassword")}
          error={errors.confirm}
          autoComplete="new-password"
          dir="ltr"
          {...form.register("confirm")}
        />
        <Button type="submit" className="w-full" loading={pending}>
          {pending ? t("auth.reset.submitting") : t("auth.reset.submit")}
        </Button>
      </form>
    </AuthPage>
  );
}
