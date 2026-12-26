/** The billing module's reads with their cache keys, and what is read again after a billing change. */
import { queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { meQuery } from "@/lib/session";
import {
  getChosenPlan,
  getReceipt,
  getSubscription,
  getUsage,
  listPackages,
  listPayments,
} from "./billing.service";

export const subscriptionQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["accounts", accountId, "subscription"],
    queryFn: ({ signal }) => getSubscription(accountId, signal),
  });

export const usageQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["accounts", accountId, "usage"],
    queryFn: ({ signal }) => getUsage(accountId, signal),
  });

/** The owner's alone: the API refuses anyone else. */
export const chosenPlanQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["accounts", accountId, "chosen-plan"],
    queryFn: ({ signal }) => getChosenPlan(accountId, signal),
  });

export { addOnsQuery } from "@/lib/add-ons-query";
export { linesQuery } from "@/lib/lines-query";

export const packagesQuery = queryOptions({
  queryKey: ["packages"],
  queryFn: ({ signal }) => listPackages(signal),
});

export const paymentsQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["accounts", accountId, "payments"],
    queryFn: ({ signal }) => listPayments(accountId, signal),
  });

export const receiptQuery = (accountId: string, paymentId: string) =>
  queryOptions({
    queryKey: ["accounts", accountId, "payments", paymentId],
    queryFn: ({ signal }) => getReceipt(accountId, paymentId, signal),
  });

/**
 * After a billing change (a plan started, paid, switched or ended, a line or add-on bought, a
 * refund): the plan decides much of what the API answers elsewhere (the store's state, social
 * channels, locked workspaces, credits, storage), so every cached read is marked stale and the
 * ones on screen are read again. This waits only for billing and `me` (it carries the plan);
 * the rest arrive behind it.
 */
export async function refreshBilling(accountId: string): Promise<void> {
  const billing = Promise.all([
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "subscription"] }),
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "payments"] }),
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "usage"] }),
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "add-ons"] }),
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "lines"] }),
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "chosen-plan"] }),
    queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
  ]);
  void queryClient.invalidateQueries({ predicate: (query) => !isBillingRead(query.queryKey, accountId) });
  await billing;
}

const BILLING_READS = new Set(["subscription", "payments", "usage", "add-ons", "lines", "chosen-plan"]);

/** A read refreshBilling waits for itself, so it is not asked twice. */
function isBillingRead(key: readonly unknown[], accountId: string): boolean {
  if (key[0] === meQuery.queryKey[0] && key.length === meQuery.queryKey.length) return true;
  return key[0] === "accounts" && key[1] === accountId && BILLING_READS.has(key[2] as string);
}
