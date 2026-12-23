/** The sites module's reads with their cache keys. */
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { getAccountWebsites, getCatalogNumbers, getCheckoutNumbers, getDomainNumbers, getDraftNumbers, getInboxNumbers, getPageNumbers, getPaymentNumbers, getStoreDomain, getStoreNumbers, listStoreReports, listStores, type StoreListFilter, type StoreReportStatus } from "./sites.service";

export const accountWebsitesKey = (accountId: string) => ["sites", "accounts", accountId, "websites"] as const;

export const accountWebsitesQuery = (accountId: string) =>
  queryOptions({
    queryKey: accountWebsitesKey(accountId),
    queryFn: ({ signal }) => getAccountWebsites(accountId, signal),
  });

const STORES = ["sites", "stores"] as const;
const REPORTS = ["sites", "store-reports"] as const;

export const storesQuery = (filter: StoreListFilter, q: string) =>
  infiniteQueryOptions({
    queryKey: [...STORES, "list", filter, q],
    queryFn: ({ pageParam, signal }) => listStores(filter, q || undefined, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const catalogNumbersQuery = queryOptions({ queryKey: [...STORES, "catalog-numbers"], queryFn: ({ signal }) => getCatalogNumbers(signal) });
export const paymentNumbersQuery = queryOptions({ queryKey: [...STORES, "payment-numbers"], queryFn: ({ signal }) => getPaymentNumbers(signal) });
export const checkoutNumbersQuery = queryOptions({ queryKey: [...STORES, "checkout-numbers"], queryFn: ({ signal }) => getCheckoutNumbers(signal) });
export const draftNumbersQuery = queryOptions({ queryKey: [...STORES, "draft-numbers"], queryFn: ({ signal }) => getDraftNumbers(signal) });
export const inboxNumbersQuery = queryOptions({ queryKey: [...STORES, "inbox-numbers"], queryFn: ({ signal }) => getInboxNumbers(signal) });
export const pageNumbersQuery = queryOptions({ queryKey: [...STORES, "page-numbers"], queryFn: ({ signal }) => getPageNumbers(signal) });
export const domainNumbersQuery = queryOptions({ queryKey: [...STORES, "domain-numbers"], queryFn: ({ signal }) => getDomainNumbers(signal) });
/** One store's own domain, read when its dialog opens. */
export const storeDomainQuery = (storeId: string) => queryOptions({ queryKey: ["sites", "store-domain", storeId] as const, queryFn: ({ signal }) => getStoreDomain(storeId, signal) });
export const storeNumbersQuery = queryOptions({ queryKey: [...STORES, "numbers"], queryFn: ({ signal }) => getStoreNumbers(signal) });

export const storeReportsQuery = (status: StoreReportStatus) =>
  infiniteQueryOptions({
    queryKey: [...REPORTS, status],
    queryFn: ({ pageParam, signal }) => listStoreReports(status, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

/** After a change to a store or a report: the lists, the numbers, and an account's websites (a store's state shows there too). */
export const refreshStores = () =>
  Promise.all([queryClient.invalidateQueries({ queryKey: STORES }), queryClient.invalidateQueries({ queryKey: REPORTS }), queryClient.invalidateQueries({ queryKey: ["sites", "accounts"] })]);
