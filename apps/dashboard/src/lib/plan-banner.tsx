import { Button } from "@orvistra/ui/ui/button";
import { Link } from "@tanstack/react-router";
import { ApiError } from "./api";
import { type MessageKey, useT } from "./i18n";
import { useAskOwner } from "./use-ask-owner";

/**
 * The ways on from an account with no plan (billing/free-account.md): the owner's way to the
 * plans, and anyone else's way to ask the owner. Used by the top bar's usage menu, the
 * marketing notice and the calendar's posts that wait for a plan. UI only.
 */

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

/**
 * The way to a plan that lets the account go live, for whoever is looking (billing/free-account.md):
 * the owner chooses one, or changes the one they have; with no plan anyone else can ask the owner;
 * on a plan without it they are told who chooses.
 */
export function PlanWay({ account }: { account: { id: string; role: string; plan: string } }) {
  const { t } = useT();
  const noPlan = account.plan === "none";
  if (account.role === "owner") return <ChoosePlan accountId={account.id} label={noPlan ? "billing.banner.choose" : "billing.change"} />;
  return noPlan ? <AskOwner accountId={account.id} /> : <span>{t("billing.banner.ownerChooses")}</span>;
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
