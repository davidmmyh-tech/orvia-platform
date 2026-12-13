import { ApiError } from "@orvia/api-client";
import { errorKeyOf } from "@orvia/api-client/form";
import { AuthLayout } from "@orvia/ui/app/auth-layout";
import { Loader } from "@orvia/ui/app/loader";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import { confirmRecovery } from "../../shared/auth.service";
import { useLinkAction } from "../../shared/use-link-action";

/** Opens the recovery confirm link from the new address: the request goes to staff. Works signed in or out. */
export function RecoverConfirmPage() {
  const { t } = useT();
  const { missingToken, pending, done, error } = useLinkAction(confirmRecovery);
  const expired = error instanceof ApiError && error.errorCode === "token_invalid";
  const message = missingToken
    ? t("auth.noToken")
    : expired
      ? t("auth.recoverConfirm.failed")
      : error
        ? t(errorKeyOf(error))
        : null;

  return (
    <AuthLayout brandName={t("app.name")} title={t("auth.recoverConfirm.title")}>
      <div className="space-y-4">
        {pending && <Loader label={t("auth.recoverConfirm.working")} />}
        {done && <p role="status">{t("auth.recoverConfirm.done")}</p>}
        {message && (
          <Alert variant="destructive">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        {expired && (
          <Button asChild variant="outline" className="w-full">
            <Link to="/recover-account">{t("auth.recoverConfirm.again")}</Link>
          </Button>
        )}
      </div>
    </AuthLayout>
  );
}
