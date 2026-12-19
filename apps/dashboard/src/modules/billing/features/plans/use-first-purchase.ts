import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { flagsQuery } from "@/lib/flags";
import { type BillingPeriod, quoteSubscription } from "../../shared/billing.service";
import { choiceOf, type Extras, keepAfter, NO_EXTRAS, slotCount } from "./first-purchase.rules";

/**
 * What a first purchase comes to (billing/renewing-lines.md): the plan and the slots the owner
 * adds, as the API quotes it, and which workspaces keep their place. Asked only while the dialog
 * is open. Nothing is charged here. No markup.
 */
export function useFirstPurchase(
  accountId: string,
  packageId: string,
  period: BillingPeriod,
  enabled: boolean,
) {
  const [extras, setExtras] = useState<Extras>(NO_EXTRAS);
  const choice = choiceOf(packageId, period, extras);
  const quote = useQuery({
    queryKey: ["accounts", accountId, "subscription-quote", choice],
    queryFn: ({ signal }) => quoteSubscription(accountId, choice, signal),
    enabled,
    // A new number keeps the last total on screen until its own arrives.
    placeholderData: keepPreviousData,
  });
  // Hidden until it is known to be on.
  const sites = useQuery(flagsQuery).data?.sites === true;
  return {
    quote,
    sites,
    extras,
    choice,
    setSlots: (feature: "workspaces" | "websites", value: number) =>
      setExtras((now) => ({ ...now, [feature]: slotCount(value) })),
    setKeep: (workspaceId: string, keep: boolean) =>
      quote.data &&
      setExtras((now) => ({ ...now, keep: keepAfter(quote.data, workspaceId, keep) })),
    reset: () => setExtras(NO_EXTRAS),
  };
}
