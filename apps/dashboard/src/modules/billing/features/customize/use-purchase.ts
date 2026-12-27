import { ApiError } from "@orvistra/api-client";
import { keepAfter } from "@orvistra/content";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { queryClient } from "@/lib/api";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { chosenPlanQuery, refreshBilling } from "../../shared/billing-queries";
import {
  type PublicPackages,
  quoteSubscription,
  setChosenPlan,
  startSubscription,
} from "../../shared/billing.service";
import { choiceOf, chosenOf, type ExtraFeature, extrasOf } from "./purchase.rules";

/** The choice is kept for later once the owner has settled on it, not at every press. */
const KEEP_AFTER_MS = 800;

/**
 * Buying a first plan (billing/customize-a-plan.md): what the owner adds, what the API says it
 * comes to and who keeps their place, and paying. The choice is the address's (`onChange`), and
 * is kept on the account so the owner can finish it later. One start key per attempt: a retry
 * after a lost answer never charges twice. No markup.
 */
export function usePurchase({
  accountId,
  pkg,
  chosen,
  onChange,
  onPaid,
}: {
  accountId: string;
  pkg: PublicPackages["packages"][number];
  chosen: ChosenPlan;
  onChange: (chosen: ChosenPlan) => void;
  onPaid: () => void;
}) {
  const [keep, setKeep] = useState<string[] | null>(null);
  const [startKey, setStartKey] = useState(() => crypto.randomUUID());
  const extras = extrasOf(pkg.extras, chosen);
  const choice = choiceOf(pkg.id, chosen.period, extras, keep);
  const quote = useQuery({
    queryKey: ["accounts", accountId, "subscription-quote", choice],
    queryFn: ({ signal }) => quoteSubscription(accountId, choice, signal),
    // A new number keeps the last total on screen until its own arrives.
    placeholderData: keepPreviousData,
  });

  const settled = quote.isSuccess && !quote.isPlaceholderData;
  const kept = JSON.stringify(chosenOf(pkg.key, chosen.period, extras));
  useEffect(() => {
    if (!settled) return;
    const timer = setTimeout(() => {
      const { packageKey, period, workspaces, websites, creditBlocks } = JSON.parse(kept) as ChosenPlan;
      setChosenPlan(accountId, { packageKey, period, workspaces, websites, creditBlocks })
        .then((saved) => queryClient.setQueryData(chosenPlanQuery(accountId).queryKey, saved))
        // Only a reminder for later: the choice itself is on screen and in the address.
        .catch(() => undefined);
    }, KEEP_AFTER_MS);
    return () => clearTimeout(timer);
  }, [accountId, kept, settled]);

  const pay = useMutation({
    mutationFn: () => startSubscription(accountId, { ...choice, startKey }),
    onSuccess: async (subscription) => {
      // A provider with a payment page sends the owner there; it comes back to billing.
      if (subscription.checkoutUrl) {
        window.location.assign(subscription.checkoutUrl);
        return;
      }
      await refreshBilling(accountId);
      onPaid();
    },
    // That payment is over: paying again is a new attempt with its own key. Any other error keeps
    // the key, so a retry after a lost answer is still the same purchase.
    onError: (error) => {
      if (error instanceof ApiError && error.errorCode === "payment_failed") setStartKey(crypto.randomUUID());
    },
  });
  /** Another choice is another purchase, with its own key. */
  const change = (next: ChosenPlan) => {
    pay.reset();
    setStartKey(crypto.randomUUID());
    onChange(next);
  };

  return {
    quote,
    /** The amount on screen is this choice's own, just answered. */
    settled: settled && !quote.isFetching,
    extras,
    setCount: (feature: ExtraFeature, value: number) => change(chosenOf(pkg.key, chosen.period, { ...extras, [feature]: value })),
    setPeriod: (period: ChosenPlan["period"]) => change(chosenOf(pkg.key, period, extras)),
    takeDeal: (packageKey: string) => change({ packageKey, period: chosen.period }),
    setKeep: (workspaceId: string, stays: boolean) => {
      if (quote.data) setKeep(keepAfter(quote.data, workspaceId, stays));
    },
    pay: () => pay.mutate(),
    paying: pay.isPending,
    error: pay.error,
  };
}
