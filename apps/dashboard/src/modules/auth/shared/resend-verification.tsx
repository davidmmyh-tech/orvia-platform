import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { useT } from "@/lib/i18n";
import { useResendVerification } from "./use-resend-verification";

/** Sends the verification link again: a button when the email is known, else an email field too. */
export function ResendVerification({ email }: { email?: string }) {
  const { t } = useT();
  const { form, submit, pending, sent } = useResendVerification(email);

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <FormError error={form.formState.errors.root} />
      {!email && (
        <TextField
          id="resend-email"
          label={t("auth.field.email")}
          error={form.formState.errors.email}
          type="email"
          autoComplete="email"
          dir="ltr"
          {...form.register("email")}
        />
      )}
      {sent && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("auth.checkEmail.resent")}
        </p>
      )}
      <Button
        type="submit"
        variant={email ? "outline" : "default"}
        className="w-full"
        loading={pending}
      >
        {pending ? t("auth.checkEmail.resending") : t("auth.checkEmail.resend")}
      </Button>
    </form>
  );
}
