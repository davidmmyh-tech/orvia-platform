/** The billing module's reads with their cache keys, and what is read again after a billing change. */
import { queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { meQuery } from "@/lib/session";
import {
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

/** After a billing change: the subscription, payments, usage, add-ons, lines, and `me` (it carries the plan). */
export async function refreshBilling(accountId: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "subscription"] }),
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "payments"] }),
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "usage"] }),
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "add-ons"] }),
    queryClient.invalidateQueries({ queryKey: ["accounts", accountId, "lines"] }),
    queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
  ]);
}
