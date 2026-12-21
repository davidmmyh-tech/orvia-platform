import { queryOptions } from "@tanstack/react-query";
import { listDiscounts } from "./discounts.service";

/** The store's discounts, with their cache key. */
export const discountsQuery = (workspaceId: string) => queryOptions({ queryKey: ["workspaces", workspaceId, "discounts"] as const, queryFn: ({ signal }) => listDiscounts(workspaceId, signal) });
