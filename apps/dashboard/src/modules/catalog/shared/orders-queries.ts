import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { getOrder, getOrderCounts, getRevenue, getSales, listOrders, listShoppers, type OrderStatus, type SalesPeriod } from "./orders.service";

/** The query keys and reads of a store's orders, shoppers and sales. */
export const ordersKey = (workspaceId: string) => ["workspaces", workspaceId, "orders"] as const;
/** What waits is read again every minute, for the menu's count. */
const COUNTS_EVERY_MS = 60_000;

export const ordersQuery = (workspaceId: string, filter: { status?: OrderStatus; q?: string }) =>
  infiniteQueryOptions({
    queryKey: [...ordersKey(workspaceId), "list", filter] as const,
    queryFn: ({ pageParam, signal }) => listOrders(workspaceId, filter, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const orderCountsQuery = (workspaceId: string) =>
  queryOptions({ queryKey: [...ordersKey(workspaceId), "counts"] as const, queryFn: ({ signal }) => getOrderCounts(workspaceId, signal), refetchInterval: COUNTS_EVERY_MS });

export const orderQuery = (workspaceId: string, orderId: string) =>
  queryOptions({ queryKey: [...ordersKey(workspaceId), "one", orderId] as const, queryFn: ({ signal }) => getOrder(workspaceId, orderId, signal) });

export const shoppersQuery = (workspaceId: string, q: string) =>
  infiniteQueryOptions({
    queryKey: ["workspaces", workspaceId, "shoppers", q] as const,
    queryFn: ({ pageParam, signal }) => listShoppers(workspaceId, q, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const salesQuery = (workspaceId: string, query: { period: SalesPeriod; first?: string; last?: string }) =>
  queryOptions({ queryKey: ["workspaces", workspaceId, "sales", query] as const, queryFn: ({ signal }) => getSales(workspaceId, query, signal), placeholderData: (previous) => previous });

export const revenueKey = (workspaceId: string) => ["workspaces", workspaceId, "revenue"] as const;
export const revenueQuery = (workspaceId: string, query: { period: SalesPeriod; first?: string; last?: string }) =>
  queryOptions({ queryKey: [...revenueKey(workspaceId), query] as const, queryFn: ({ signal }) => getRevenue(workspaceId, query, signal), placeholderData: (previous) => previous });
