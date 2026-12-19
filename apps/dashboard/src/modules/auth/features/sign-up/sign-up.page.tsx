import { CountryPicker } from "@orvistra/ui/app/country-picker";
import { Field, fieldAria, FormError, PasswordField, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Controller } from "react-hook-form";
import { FlagClosed } from "@/lib/flag-gate";
import { useT } from "@/lib/i18n";
import { AuthPage } from "../../shared/auth-page";
import { AuthBrandPanel } from "../../shared/auth-brand-panel";
import { AuthFooterLink } from "../../shared/auth-links";
import { ResendVerification } from "../../shared/resend-verification";
import { useSignUp } from "./use-sign-up";

/** One screen: you, your first business and its billing country. Then "check your email". UI only; see useSignUp. */
export function SignUpPage() {
  const { t } = useT();
  const { form, submit, pending, sentTo } = useSignUp();
  const { errors } = form.formState;

  if (sentTo) {
    return (
      <AuthPage title={t("auth.checkEmail.title")} aside={<AuthBrandPanel />}>
        <div className="space-y-4">
          <p>{t("auth.checkEmail.body", { email: sentTo })}</p>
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
          <Controller
            control={form.control}
            name="country"
            render={({ field }) => (
              <Field
                id="country"
                label={t("auth.field.country")}
                hint={t("auth.field.countryHint")}
                error={errors.country}
              >
                <CountryPicker
                  {...fieldAria("country", {
                    hint: t("auth.field.countryHint"),
                    error: errors.country,
                  })}
                  value={field.value}
                  onChange={field.onChange}
                  placeholder={t("auth.field.countryPlaceholder")}
                />
              </Field>
            )}
          />
          <Button type="submit" className="w-full" loading={pending}>
            {pending ? t("auth.signUp.submitting") : t("auth.signUp.submit")}
          </Button>
          <AuthFooterLink question={t("auth.signUp.haveAccount")} to="/sign-in">
            {t("auth.signUp.signInLink")}
          </AuthFooterLink>
        </form>
      </FlagClosed>
    </AuthPage>
  );
}
