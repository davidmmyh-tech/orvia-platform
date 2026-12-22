import { Button } from "@orvistra/ui/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@orvistra/ui/ui/popover";
import { Link } from "@tanstack/react-router";
import { CircleDot } from "lucide-react";
import { ApiError } from "./api";
import { type MessageKey, useT } from "./i18n";
import type { Me } from "./session";
import { useAskOwner } from "./use-ask-owner";

/**
 * The account's state in the top bar, for an account with no plan (billing/free-account.md): a
 * small chip, "Free account" or "Plan ended", whose popover says what works and what going live
 * needs, with the owner's way to the plans or anyone else's way to ask the owner. It replaced the
 * banner above every page (owner, 2026-12-21: it took the pages' room). Text from the billing
 * module's messages (`billing.banner.*`, `billing.status.*`). UI only.
 */
export function PlanStatus({ account }: { account: Me["accounts"][number] }) {
  const { t } = useT();
  if (account.deletionScheduledFor || account.plan !== "none") return null;
  const ended = account.planEnded;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className={ended ? "bg-tone-warn text-tone-warn-foreground hover:bg-tone-warn" : "text-muted-foreground"}>
          <CircleDot aria-hidden />
          {t(ended ? "billing.status.ended" : "billing.status.free")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3 text-sm">
        <p>{t(ended ? "billing.banner.ended" : "billing.banner.free")}</p>
        {account.role === "owner" ? <ChoosePlan accountId={account.id} /> : <AskOwner accountId={account.id} />}
      </PopoverContent>
    </Popover>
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
