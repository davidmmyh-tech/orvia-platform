import { errorKeyOf } from "@orvia/api-client/form";
import { ApiError } from "@orvia/api-client";
import { AuthLayout } from "@orvia/ui/app/auth-layout";
import { Loader } from "@orvia/ui/app/loader";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { useT } from "@/lib/i18n";
import { AuthFooterLink } from "../../shared/auth-links";
import { ResendVerification } from "../../shared/resend-verification";
import { useVerifyEmail } from "./use-verify-email";

/** Opens the verification link. Refused: a form to send a new one. UI only; see useVerifyEmail. */
export function VerifyEmailPage({ onVerified }: { onVerified: (workspaceId: string) => void }) {
  const { t } = useT();
  const { missingToken, pending, done, error } = useVerifyEmail(onVerified);

  if (pending || done) {
    return (
      <AuthLayout brandName={t("app.name")} title={t("auth.verify.title")}>
        <Loader label={t("auth.verify.working")} />
      </AuthLayout>
    );
  }

  const tokenRefused =
    missingToken || (error instanceof ApiError && error.errorCode === "token_invalid");
  return (
    <AuthLayout brandName={t("app.name")} title={t("auth.verify.failedTitle")}>
      <div className="space-y-4">
        <Alert variant="destructive">
          <AlertDescription>
            {missingToken
              ? t("auth.noToken")
              : tokenRefused
                ? t("auth.verify.failed")
                : t(errorKeyOf(error))}
          </AlertDescription>
        </Alert>
        {tokenRefused && <ResendVerification />}
        <AuthFooterLink to="/sign-in">{t("auth.verify.signInLink")}</AuthFooterLink>
      </div>
    </AuthLayout>
  );
}
