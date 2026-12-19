import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription, AlertTitle } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { type MessageKey, useT } from "./i18n";
import type { Me } from "./session";
import { useCancelRecovery } from "./use-cancel-recovery";

type Suspension = NonNullable<Me["accounts"][number]["suspension"]>;

/**
 * Pages that stay open while an account is suspended (admin-views-bounces-and-recovery.md):
 * the user's own settings (leaving), and the owner's account settings and deletion page.
 */
export function openWhileSuspended(pathname: string): boolean {
  return (
    pathname.startsWith("/settings") || /^\/accounts\/[^/]+\/(settings|deletion)/.test(pathname)
  );
}

/** In place of the page, for a suspended account: why, staff's note as written, and what still works. */
export function AccountSuspended({
  suspension,
  accountId,
  owner,
}: {
  suspension: Suspension;
  accountId: string;
  owner: boolean;
}) {
  const { t } = useT();
  return (
    <section
      role="alert"
      aria-labelledby="suspended-title"
      className="mx-auto max-w-xl space-y-4 py-12"
    >
      <h1 id="suspended-title" className="font-display text-3xl font-semibold">
        {t("status.suspended.title")}
      </h1>
      <p>
        {t("status.suspended.reason", {
          reason: t(`status.reason.${suspension.reason}` as MessageKey),
        })}
      </p>
      {suspension.message && (
        <Alert>
          <AlertTitle>{t("status.suspended.message")}</AlertTitle>
          <AlertDescription className="whitespace-pre-wrap">
            <bdi>{suspension.message}</bdi>
          </AlertDescription>
        </Alert>
      )}
      <p className="text-muted-foreground">{t("status.suspended.body")}</p>
      <p className="text-muted-foreground">{t("status.suspended.contact")}</p>
      <div className="flex flex-wrap gap-2">
        {owner && (
          <Button asChild>
            <Link to="/accounts/$accountId/settings" params={{ accountId }}>
              {t("status.suspended.settings")}
            </Link>
          </Button>
        )}
        <Button asChild variant="outline">
          <Link to="/settings/profile">{t("status.suspended.profile")}</Link>
        </Button>
      </div>
    </section>
  );
}

/** Above every page: emails to the user stopped, or someone asked to recover their account. */
export function AccountBanners({ me }: { me: Me }) {
  const { t } = useT();
  const recovery = useCancelRecovery();
  return (
    <>
      {me.user.emailSuppressed && (
        <Alert className="mb-6">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{t("status.suppressed.body", { email: me.user.email })}</span>
            <Button asChild size="sm" variant="outline">
              <Link to="/settings/profile">{t("status.suppressed.profile")}</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {(me.user.recoveryRequestWaiting || recovery.done) && (
        <Alert variant={recovery.done ? "default" : "destructive"} className="mb-6">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {recovery.done ? (
              <span role="status">{t("status.recovery.canceled")}</span>
            ) : (
              <>
                <span>{t("status.recovery.body")}</span>
                <Button
                  size="sm"
                  variant="destructive"
                  loading={recovery.pending}
                  onClick={recovery.cancel}
                >
                  {t("status.recovery.cancel")}
                </Button>
                {recovery.error != null && (
                  <span className="w-full">{t(errorKeyOf(recovery.error))}</span>
                )}
              </>
            )}
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
