import { FormError, PasswordField, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { FlagClosed } from "@/lib/flag-gate";
import { useT } from "@/lib/i18n";
import { AuthPage } from "../../shared/auth-page";
import { AuthBrandPanel } from "../../shared/auth-brand-panel";
import { AuthFooterLink } from "../../shared/auth-links";
import { ChosenPlanCard, PlanSteps } from "../../shared/chosen-plan-card";
import { ResendVerification } from "../../shared/resend-verification";
import { useSignUp } from "./use-sign-up";

/** One screen: you and your first business. Then "check your email". UI only; see useSignUp. */
export function SignUpPage({ chosen }: { chosen?: ChosenPlan } = {}) {
  const { t } = useT();
  const { form, submit, pending, sentTo } = useSignUp(chosen);
  const { errors } = form.formState;

  if (sentTo) {
    return (
      <AuthPage title={t("auth.checkEmail.title")} aside={<AuthBrandPanel />}>
        <div className="space-y-4">
          {chosen && <PlanSteps />}
          <p>{t("auth.checkEmail.body", { email: sentTo })}</p>
          {chosen && <p className="text-muted-foreground">{t("auth.chosen.afterEmail")}</p>}
          <ResendVerification email={sentTo} />
        </div>
      </AuthPage>
    );
  }

  return (
    <AuthPage
      title={t("auth.signUp.title")}
      description={t("auth.signUp.intro")}
      aside={<AuthBrandPanel />}
    >
      {chosen && (
        <div className="space-y-4">
          <PlanSteps />
          <ChosenPlanCard chosen={chosen} />
        </div>
      )}
      <FlagClosed flag="customer_signup">
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <TextField
              id="name"
              label={t("auth.field.name")}
              error={errors.name}
              autoComplete="name"
              {...form.register("name")}
            />
            <TextField
              id="email"
              label={t("auth.field.email")}
              error={errors.email}
              type="email"
              autoComplete="email"
              dir="ltr"
              {...form.register("email")}
            />
          </div>
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <PasswordField
              id="password"
              label={t("auth.field.password")}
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
          </div>
          <TextField
            id="businessName"
            label={t("auth.field.businessName")}
            hint={t("auth.field.businessNameHint")}
            error={errors.businessName}
            autoComplete="organization"
            {...form.register("businessName")}
          />
          <TextField
            id="phone"
            label={t("auth.field.phone")}
            hint={t("auth.field.phoneHint")}
            error={errors.phone}
            type="tel"
            autoComplete="tel"
            dir="ltr"
            {...form.register("phone")}
          />
          <Button type="submit" className="w-full" loading={pending}>
            {pending ? t("auth.signUp.submitting") : t("auth.signUp.submit")}
          </Button>
          <AuthFooterLink question={t("auth.signUp.haveAccount")} to="/sign-in" chosen={chosen}>
            {t("auth.signUp.signInLink")}
          </AuthFooterLink>
        </form>
      </FlagClosed>
    </AuthPage>
  );
}
