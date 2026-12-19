import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { packagesQuery, subscriptionQuery } from "../../shared/billing-queries";
import type { BillingPeriod } from "../../shared/billing.service";

/** The packages on sale in the account's region, and the period being looked at. No markup. */
export function usePlans(accountId: string) {
  const state = useQuery(subscriptionQuery(accountId));
  const packages = useQuery(packagesQuery);
  const live =
    state.data?.subscription && state.data.subscription.status !== "canceled"
      ? state.data.subscription
      : null;
  const [period, setPeriod] = useState<BillingPeriod | null>(null);
  return { state, packages, live, period: period ?? live?.period ?? "month_1", setPeriod };
}
