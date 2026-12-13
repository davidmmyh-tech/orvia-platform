import { AuthLayout } from "@orvia/ui/app/auth-layout";
import { Field, fieldAria, FormError, TextField } from "@orvia/ui/app/form-field";
import { Button } from "@orvia/ui/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvia/ui/ui/select";
import { useMemo } from "react";
import { Controller } from "react-hook-form";
import { countryOptions } from "@/lib/countries";
import { FlagClosed } from "@/lib/flag-gate";
import { useT } from "@/lib/i18n";
import { AuthFooterLink } from "../../shared/auth-links";
import { ResendVerification } from "../../shared/resend-verification";
import { useSignUp } from "./use-sign-up";

/** One screen: you, your first business and its billing country. Then "check your email". UI only; see useSignUp. */
export function SignUpPage() {
  const { t, locale } = useT();
  const { form, submit, pending, sentTo } = useSignUp();
  const { errors } = form.formState;
  const countries = useMemo(() => countryOptions(locale), [locale]);

  if (sentTo) {
    return (
      <AuthLayout brandName={t("app.name")} title={t("auth.checkEmail.title")}>
        <div className="space-y-4">
          <p>{t("auth.checkEmail.body", { email: sentTo })}</p>
          <ResendVerification email={sentTo} />
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      brandName={t("app.name")}
      title={t("auth.signUp.title")}
      description={t("auth.signUp.intro")}
      wide
    >
      <FlagClosed flag="customer_signup">
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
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
          <TextField
            id="password"
            label={t("auth.field.password")}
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
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    {...fieldAria("country", {
                      hint: t("auth.field.countryHint"),
                      error: errors.country,
                    })}
                    className="w-full"
                  >
                    <SelectValue placeholder={t("auth.field.countryPlaceholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {countries.map((country) => (
                      <SelectItem key={country.code} value={country.code}>
                        {country.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
    </AuthLayout>
  );
}
