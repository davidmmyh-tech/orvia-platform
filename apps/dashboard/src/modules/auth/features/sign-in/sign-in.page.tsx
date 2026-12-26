import { FormError, PasswordField, TextField } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { useT } from "@/lib/i18n";
import { AuthPage } from "../../shared/auth-page";
import { AuthBrandPanel } from "../../shared/auth-brand-panel";
import { AuthFooterLink } from "../../shared/auth-links";
import { ChosenPlanCard, PlanSteps } from "../../shared/chosen-plan-card";
import { ResendVerification } from "../../shared/resend-verification";
import { useSignIn } from "./use-sign-in";

/** Email and password. UI only; the logic is in useSignIn. */
/** `notice`: why the visitor is here, after a password change or deleting their user. */
export type SignInNotice = "password-changed" | "user-deleted";

export function SignInPage({
  onSignedIn,
  notice,
  chosen,
}: {
  onSignedIn: () => void;
  notice?: SignInNotice;
  /** A plan chosen on the landing: after signing in the person goes on with it. */
  chosen?: ChosenPlan;
}) {
  const { t } = useT();
  const { form, submit, pending, problem } = useSignIn({ onSignedIn });
  const { errors } = form.formState;

  return (
    <AuthPage title={t("auth.signIn.title")} aside={<AuthBrandPanel />}>
      <div className="space-y-4">
        {chosen && (
          <>
            <PlanSteps />
            <ChosenPlanCard chosen={chosen} />
          </>
        )}
        {notice && (
          <Alert>
            <AlertDescription>
              {t(
                notice === "password-changed"
                  ? "auth.signIn.passwordChanged"
                  : "auth.signIn.userDeleted",
              )}
            </AlertDescription>
          </Alert>
        )}
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          {problem?.kind === "delayed" && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>
                {t("auth.signIn.delayed", { seconds: problem.seconds })}
              </AlertDescription>
            </Alert>
          )}
          {problem?.kind === "notVerified" && (
            <Alert role="alert">
              <AlertDescription>{t("auth.signIn.notVerified")}</AlertDescription>
            </Alert>
          )}
          <TextField
            id="email"
            label={t("auth.field.email")}
            error={errors.email}
            type="email"
            autoComplete="email"
            dir="ltr"
            {...form.register("email")}
          />
          <PasswordField
            id="password"
            label={t("auth.field.password")}
            error={errors.password}
            autoComplete="current-password"
            dir="ltr"
            {...form.register("password")}
          />
          <Button type="submit" className="w-full" loading={pending}>
            {pending ? t("auth.signIn.submitting") : t("auth.signIn.submit")}
          </Button>
        </form>
        {problem?.kind === "notVerified" && <ResendVerification email={problem.email} />}
        <AuthFooterLink to="/forgot-password" chosen={chosen}>{t("auth.signIn.forgot")}</AuthFooterLink>
        <AuthFooterLink question={t("auth.signIn.lostEmail")} to="/recover-account">
          {t("auth.signIn.recoverLink")}
        </AuthFooterLink>
        <AuthFooterLink question={t("auth.signIn.noAccount")} to="/sign-up" chosen={chosen}>
          {t("auth.signIn.signUpLink")}
        </AuthFooterLink>
      </div>
    </AuthPage>
  );
}
