/** The billing module's reads with their cache keys, and what is read again after a change. */
import { infiniteQueryOptions, keepPreviousData, queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import {
  getAccountBilling,
  getAccountLimits,
  getAccountLines,
  getCreditLedger,
  getBillingOverview,
  getRefundRequest,
  listPackagesOnSale,
  listPayments,
  listRefundRequests,
  type PaymentsFilter,
} from "./billing.service";

export const paymentsQuery = (filter: PaymentsFilter) =>
  queryOptions({
    queryKey: ["billing", "payments", filter],
    queryFn: ({ signal }) => listPayments(filter, signal),
    placeholderData: keepPreviousData,
  });

export const billingOverviewQuery = queryOptions({
  queryKey: ["billing", "overview"],
  queryFn: ({ signal }) => getBillingOverview(signal),
});

export const refundRequestsQuery = queryOptions({
  queryKey: ["billing", "refund-requests"],
  queryFn: ({ signal }) => listRefundRequests(signal),
});

export const refundRequestQuery = (requestId: string) =>
  queryOptions({
    queryKey: ["billing", "refund-requests", requestId],
    queryFn: ({ signal }) => getRefundRequest(requestId, signal),
  });

/** What the plans page shows customers: the packages on sale with what can be added to each. */
export const packagesOnSaleQuery = queryOptions({
  queryKey: ["billing", "packages-on-sale"],
  queryFn: ({ signal }) => listPackagesOnSale(signal),
});

export const accountBillingQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["billing", "accounts", accountId],
    queryFn: ({ signal }) => getAccountBilling(accountId, signal),
  });

export const accountLinesQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["billing", "accounts", accountId, "lines"],
    queryFn: ({ signal }) => getAccountLines(accountId, signal),
  });

export const accountLimitsQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["billing", "accounts", accountId, "limits"],
    queryFn: ({ signal }) => getAccountLimits(accountId, signal),
  });

/** An account's credit ledger, a page at a time (100 entries). */
export const creditLedgerQuery = (accountId: string) =>
  infiniteQueryOptions({
    queryKey: ["billing", "accounts", accountId, "credit-ledger"],
    queryFn: ({ signal, pageParam }) => getCreditLedger(accountId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

/** After a decision or a change: every billing list and number. */
export const refreshBilling = () => queryClient.invalidateQueries({ queryKey: ["billing"] });
