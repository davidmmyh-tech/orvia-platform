import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { AuthLayout } from "@orvia/ui/app/auth-layout";
import { MIN_PASSWORD_LENGTH } from "@/lib/form/fields";
import { FormError, TextField } from "@orvia/ui/app/form-field";
import type { SetupStatus } from "../../shared/setup-query";
import { useSetup } from "./use-setup";

/**
 * Creates the first admin on an empty install (docs/features/first-time-setup.md).
 * UI only; the logic is in useSetup.
 */
export function SetupPage({ status, onDone }: { status: SetupStatus; onDone: () => void }) {

  return (
    <AuthLayout
      wide
      brandName="Orvia Admin"
      title="Set up Orvia Admin"
      description={status.status === "open" ? "Create the first admin account. You'll use it to add the rest of your team." : undefined}
    >
      {status.status === "closed" ? (
        <Alert>
          <AlertDescription>{"Setup isn't open on this server. Set SETUP_TOKEN on the API and restart it, or create the first admin with the staff:create command."}</AlertDescription>
        </Alert>
      ) : (
        <SetupForm status={status} onDone={onDone} />
      )}
    </AuthLayout>
  );
}

function SetupForm({ status, onDone }: { status: SetupStatus; onDone: () => void }) {
  const { form, submit, pending } = useSetup({ status, onDone });
  const { errors } = form.formState;

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <FormError error={form.formState.errors.root} />
      {status.tokenRequired && (
        <TextField
          id="setupToken"
          label="Setup token"
          hint="The SETUP_TOKEN value set on the API server."
          error={errors.setupToken}
          type="password"
          autoComplete="off"
          dir="ltr"
          {...form.register("setupToken")}
        />
      )}
      <TextField
        id="displayName"
        label="Your name"
        error={errors.displayName}
        autoComplete="name"
        {...form.register("displayName")}
      />
      <TextField
        id="username"
        label="Username"
        hint="3 to 32 characters: a-z, 0-9, dot, dash or underscore."
        error={errors.username}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        dir="ltr"
        {...form.register("username")}
      />
      <TextField
        id="password"
        label="Password"
        hint="At least 12 characters. It can't be recovered, only reset on the server."
        error={errors.password}
        type="password"
        autoComplete="new-password"
        dir="ltr"
        minLength={MIN_PASSWORD_LENGTH}
        {...form.register("password")}
      />
      <TextField
        id="confirm"
        label="Confirm password"
        error={errors.confirm}
        type="password"
        autoComplete="new-password"
        dir="ltr"
        {...form.register("confirm")}
      />
      <Button type="submit" className="w-full" loading={pending}>
        {pending ? "Creating account…" : "Create admin account"}
      </Button>
    </form>
  );
}
