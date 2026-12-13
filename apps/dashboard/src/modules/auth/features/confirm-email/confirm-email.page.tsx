import { ApiError } from "@orvia/api-client";
import { errorKeyOf } from "@orvia/api-client/form";
import { AuthLayout } from "@orvia/ui/app/auth-layout";
import { Loader } from "@orvia/ui/app/loader";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { queryClient } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { meQuery } from "@/lib/session";
import { confirmEmailChange } from "../../shared/auth.service";
import { useLinkAction } from "../../shared/use-link-action";

/** Opens the email-change link. Works signed in or out. */
export function ConfirmEmailPage() {
  const { t } = useT();
  const { missingToken, pending, done, error } = useLinkAction(
    confirmEmailChange,
    () => void queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
  );

  const message = missingToken
    ? t("auth.noToken")
    : error instanceof ApiError && error.errorCode === "token_invalid"
      ? t("auth.confirmEmail.failed")
      : error
        ? t(errorKeyOf(error))
        : null;

  return (
    <AuthLayout brandName={t("app.name")} title={t("auth.confirmEmail.title")}>
      <div className="space-y-4">
        {pending && <Loader label={t("auth.confirmEmail.working")} />}
        {done && <p role="status">{t("auth.confirmEmail.done")}</p>}
        {message && (
          <Alert variant="destructive">
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        {!pending && (
          <Button asChild variant="outline" className="w-full">
            <Link to="/settings/profile">{t("auth.confirmEmail.toProfile")}</Link>
          </Button>
        )}
      </div>
    </AuthLayout>
  );
}
