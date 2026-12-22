import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ApiError } from "./api";
import { type MessageKey, useT } from "./i18n";
import type { Me } from "./session";
import { useAskOwner } from "./use-ask-owner";

/**
 * Above the pages of an account with no plan (billing/free-account.md). On the free account (never
 * paid) a quiet line: everything works, and going live needs a plan. After a paid plan ended: that
 * it ended and what still works. The owner gets the way to choose a plan; everyone else can ask
 * the owner. Text from the billing module's messages (`billing.banner.*`). UI only.
 */
export function PlanBanner({ account }: { account: Me["accounts"][number] }) {
  const { t } = useT();
  if (account.deletionScheduledFor || account.plan !== "none") return null;
  const action =
    account.role === "owner" ? <ChoosePlan accountId={account.id} /> : <AskOwner accountId={account.id} />;
  if (!account.planEnded) {
    // The free account is a normal state, not a problem: no tone, no alert.
    return (
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
        <span>{t("billing.banner.free")}</span>
        {action}
      </div>
    );
  }
  return (
    <Alert className="mb-6">
      <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
        <span>{t("billing.banner.ended")}</span>
        {action}
      </AlertDescription>
    </Alert>
  );
}

/** The owner's way to the plans. */
export function ChoosePlan({ accountId, label = "billing.banner.choose" }: { accountId: string; label?: MessageKey }) {
  const { t } = useT();
  return (
    <Button asChild size="sm" variant="outline">
      <Link to="/accounts/$accountId/billing/plans" params={{ accountId }}>
        {t(label)}
      </Link>
    </Button>
  );
}

/** "Ask the owner": one email a day to the owner; then it says it is done. Only while the account has no plan. */
export function AskOwner({ accountId }: { accountId: string }) {
  const { t } = useT();
  const { ask, pending, done, already, error } = useAskOwner(accountId);
  if (done || already) {
    return (
      <span role="status" className="font-semibold">
        {t(done ? "billing.banner.asked" : "billing.banner.alreadyAsked")}
      </span>
    );
  }
  return (
    <span className="flex flex-col items-end gap-1">
      <Button size="sm" variant="outline" onClick={ask} loading={pending}>
        {t("billing.banner.ask")}
      </Button>
      {error && (
        <span role="alert" className="text-[13px] font-semibold text-error">
          {t(
            error instanceof ApiError
              ? (`error.${error.errorCode}` as MessageKey)
              : "error.service_unavailable",
          )}
        </span>
      )}
    </span>
  );
}
