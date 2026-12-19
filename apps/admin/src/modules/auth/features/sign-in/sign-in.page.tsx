import { Button } from "@orvistra/ui/ui/button";
import { AuthLayout } from "@orvistra/ui/app/auth-layout";
import { FormError, PasswordField, TextField } from "@orvistra/ui/app/form-field";
import { useSignIn } from "./use-sign-in";

/**
 * Username and password, given to you by an admin. No "forgot password" link:
 * an admin sets a new one (docs/features/staff-login.md). UI only; the logic is in useSignIn.
 */
export function SignInPage({ onSignedIn }: { onSignedIn: () => void }) {
  const { form, submit, pending } = useSignIn({ onSignedIn });
  const { errors } = form.formState;

  return (
    <AuthLayout brandName="Orvistra Admin" title="Sign in to Orvistra Admin">
      <form className="space-y-4" onSubmit={submit} noValidate>
        <FormError error={form.formState.errors.root} />
        <TextField
          id="username"
          label="Username"
          error={errors.username}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          dir="ltr"
          {...form.register("username")}
        />
        <PasswordField
          id="password"
          label="Password"
          error={errors.password}
          autoComplete="current-password"
          dir="ltr"
          {...form.register("password")}
        />
        <Button type="submit" className="w-full" loading={pending}>
          {pending ? "Signing in…" : "Sign in"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">Forgot your password? Ask an admin to set a new one.</p>
      </form>
    </AuthLayout>
  );
}
