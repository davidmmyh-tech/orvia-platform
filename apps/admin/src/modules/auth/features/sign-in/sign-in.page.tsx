import { Button } from "@orvia/ui/ui/button";
import { AuthLayout } from "@orvia/ui/app/auth-layout";
import { FormError, TextField } from "@orvia/ui/app/form-field";
import { useT } from "@/lib/i18n";
import { useSignIn } from "./use-sign-in";

/**
 * Username and password, given to you by an admin. No "forgot password" link:
 * an admin sets a new one (docs/features/staff-login.md). UI only; the logic is in useSignIn.
 */
export function SignInPage({ onSignedIn }: { onSignedIn: () => void }) {
  const { t } = useT();
  const { form, submit, pending } = useSignIn({ onSignedIn });
  const { errors } = form.formState;

  return (
    <AuthLayout brandName={t("app.name")} title={t("auth.signIn.title")}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <FormError error={form.formState.errors.root} />
        <TextField
          id="username"
          label={t("auth.signIn.username")}
          error={errors.username}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          {...form.register("username")}
        />
        <TextField
          id="password"
          label={t("auth.signIn.password")}
          error={errors.password}
          type="password"
          autoComplete="current-password"
          dir="ltr"
          {...form.register("password")}
        />
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? t("auth.signIn.submitting") : t("auth.signIn.submit")}
        </Button>
        <p className="text-center text-sm text-muted-foreground">{t("auth.signIn.help")}</p>
      </form>
    </AuthLayout>
  );
}
