import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { refreshBilling } from "../../shared/billing-queries";
import {
  buyLines,
  type Lines,
  type PublicPackages,
  quoteChange,
  scheduleChange,
  setNextCredits,
  type Subscription,
} from "../../shared/billing.service";
import { changesOf, pickFrom, pickOver, type PlanPick, quoteBody, savedPick } from "./change.rules";

export type Done = { bought: boolean; saved: boolean };

/**
 * Changing a live plan (billing/customize-a-plan.md): what the owner picks over what is saved,
 * what the API says is due today and with the next payment, and saving it. What starts with the
 * next period is saved first and costs nothing now; the places are bought last, in one payment.
 * A step that fails leaves the ones before it saved, and what is left stays picked. No markup.
 */
export function useChange({
  accountId,
  subscription,
  lines,
  packages,
  chosen,
  onDone,
}: {
  accountId: string;
  subscription: Subscription;
  lines: Lines;
  packages: PublicPackages["packages"];
  chosen?: ChosenPlan;
  /** What went through: places bought now, and what starts with the next payment. */
  onDone: (done: Done) => void;
}) {
  const [picked, setPicked] = useState<Partial<PlanPick>>(() => pickFrom(chosen, packages));
  const [purchaseKey, setPurchaseKey] = useState(() => crypto.randomUUID());
  /** The next period's part went through and the rest did not. */
  const [partly, setPartly] = useState(false);
  const saved = savedPick(subscription, lines);
  const pick = pickOver(saved, picked);
  const changes = changesOf(saved, pick);
  const body = quoteBody(saved, pick);
  const quote = useQuery({
    // Under the lines: a workspace given up or an unlock asks for the amounts again.
    queryKey: ["accounts", accountId, "lines", "change-quote", body],
    queryFn: ({ signal }) => quoteChange(accountId, body, signal),
    placeholderData: keepPreviousData,
  });

  const save = useMutation({
    mutationFn: async () => {
      let done = false;
      try {
        if (changes.terms) {
          await scheduleChange(accountId, { packageId: pick.packageId, period: pick.period });
          done = true;
        }
        // A package with no limit on credits takes none.
        if (changes.credits && quote.data?.credits.unavailable !== "unlimited") {
          await setNextCredits(accountId, pick.aiCredits);
          done = true;
        }
        return changes.buying ? await buyLines(accountId, { ...changes.buys, purchaseKey }) : null;
      } catch (error) {
        setPartly(done);
        throw error;
      }
    },
    onSuccess: async (purchase) => {
      // A provider with a payment page sends the owner there; it comes back to billing.
      if (purchase?.checkoutUrl) {
        window.location.assign(purchase.checkoutUrl);
        return;
      }
      await refreshBilling(accountId);
      onDone({ bought: changes.buying, saved: changes.terms || changes.credits });
    },
    onError: () => refreshBilling(accountId),
  });
  const change = (next: Partial<PlanPick>) => {
    save.reset();
    setPartly(false);
    setPurchaseKey(crypto.randomUUID());
    setPicked((now) => ({ ...now, ...next }));
  };

  return {
    quote,
    settled: quote.isSuccess && !quote.isPlaceholderData && !quote.isFetching,
    saved,
    pick,
    changes,
    change,
    /** Another package alone, in place of this one with everything added to it. */
    takeDeal: (packageId: string) => change({ packageId, workspaces: 0, websites: 0, aiCredits: 0 }),
    save: () => save.mutate(),
    saving: save.isPending,
    error: save.error,
    partly,
  };
}
