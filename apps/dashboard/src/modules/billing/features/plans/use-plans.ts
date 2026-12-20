import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ChosenPlan } from "@/lib/chosen-plan";
import { packagesQuery, subscriptionQuery } from "../../shared/billing-queries";
import type { BillingPeriod } from "../../shared/billing.service";

/**
 * The packages on sale, and the period being looked at: the one picked here, else the one chosen on
 * the landing while some package is sold for it, else the live plan's, else a month. No markup.
 */
export function usePlans(accountId: string, chosen?: ChosenPlan) {
  const state = useQuery(subscriptionQuery(accountId));
  const packages = useQuery(packagesQuery);
  const live =
    state.data?.subscription && state.data.subscription.status !== "canceled"
      ? state.data.subscription
      : null;
  const [picked, setPeriod] = useState<BillingPeriod | null>(null);
  const sold = (period: BillingPeriod) =>
    packages.data?.packages.some((pkg) => pkg.prices.some((price) => price.period === period)) ??
    false;
  const landed = chosen && sold(chosen.period) ? chosen.period : null;
  return {
    state,
    packages,
    live,
    period: picked ?? landed ?? live?.period ?? "month_1",
    setPeriod,
  };
}
