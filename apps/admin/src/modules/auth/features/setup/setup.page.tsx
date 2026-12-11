import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { AuthLayout } from "@orvia/ui/app/auth-layout";
import { MIN_PASSWORD_LENGTH } from "@/lib/form/fields";
import { FormError, TextField } from "@orvia/ui/app/form-field";
import { useT } from "@/lib/i18n";
import type { SetupStatus } from "../../shared/setup-query";
import { useSetup } from "./use-setup";

/**
 * Creates the first admin on an empty install (docs/features/first-time-setup.md).
 * UI only; the logic is in useSetup.
 */
export function SetupPage({ status, onDone }: { status: SetupStatus; onDone: () => void }) {
  const { t } = useT();

  return (
    <AuthLayout
      wide
      brandName={t("app.name")}
      title={t("auth.setup.title")}
      description={status.status === "open" ? t("auth.setup.intro") : undefined}
    >
      {status.status === "closed" ? (
        <Alert>
          <AlertDescription>{t("auth.setup.closed")}</AlertDescription>
        </Alert>
      ) : (
        <SetupForm status={status} onDone={onDone} />
      )}
    </AuthLayout>
  );
}

function SetupForm({ status, onDone }: { status: SetupStatus; onDone: () => void }) {
  const { t } = useT();
  const { form, submit, pending } = useSetup({ status, onDone });
  const { errors } = form.formState;

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <FormError error={form.formState.errors.root} />
      {status.tokenRequired && (
        <TextField
          id="setupToken"
          label={t("auth.setup.token")}
          hint={t("auth.setup.tokenHint")}
          error={errors.setupToken}
          type="password"
          autoComplete="off"
          dir="ltr"
          {...form.register("setupToken")}
        />
      )}
      <TextField
        id="displayName"
        label={t("auth.setup.displayName")}
        error={errors.displayName}
        autoComplete="name"
        {...form.register("displayName")}
      />
      <TextField
        id="username"
        label={t("auth.setup.username")}
        hint={t("auth.setup.usernameHint")}
        error={errors.username}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        dir="ltr"
        {...form.register("username")}
      />
      <TextField
        id="password"
        label={t("auth.setup.password")}
        hint={t("auth.setup.passwordHint")}
        error={errors.password}
        type="password"
        autoComplete="new-password"
        dir="ltr"
        minLength={MIN_PASSWORD_LENGTH}
        {...form.register("password")}
      />
      <TextField
        id="confirm"
        label={t("auth.setup.confirmPassword")}
        error={errors.confirm}
        type="password"
        autoComplete="new-password"
        dir="ltr"
        {...form.register("confirm")}
      />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? t("auth.setup.submitting") : t("auth.setup.submit")}
      </Button>
    </form>
  );
}
