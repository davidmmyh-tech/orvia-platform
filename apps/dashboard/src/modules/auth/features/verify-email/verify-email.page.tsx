import { errorKeyOf } from "@orvistra/api-client/form";
import { ApiError } from "@orvistra/api-client";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { useT } from "@/lib/i18n";
import type { Verified } from "../../shared/auth.service";
import { AuthPage } from "../../shared/auth-page";
import { AuthFooterLink } from "../../shared/auth-links";
import { ResendVerification } from "../../shared/resend-verification";
import { useVerifyEmail } from "./use-verify-email";

/** Opens the verification link. Refused: a form to send a new one. UI only; see useVerifyEmail. */
export function VerifyEmailPage({ onVerified }: { onVerified: (verified: Verified) => void }) {
  const { t } = useT();
  const { missingToken, pending, done, error } = useVerifyEmail(onVerified);

  if (pending || done) {
    return (
      <AuthPage title={t("auth.verify.title")}>
        <Loader label={t("auth.verify.working")} />
      </AuthPage>
    );
  }

  const tokenRefused =
    missingToken || (error instanceof ApiError && error.errorCode === "token_invalid");
  return (
    <AuthPage title={t("auth.verify.failedTitle")}>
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
    </AuthPage>
  );
}
