import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "./api";

export type Lines = components["schemas"]["LinesDto"];
export type LineFeature = components["schemas"]["LineFeature"];

/**
 * The account's renewing lines (billing/renewing-lines.md): its paid slots and what uses each,
 * what one more costs today, the next renewal and the locked workspaces. Here, not in billing,
 * because "Buy more" at the workspace limit asks whether a slot is on sale.
 */
export const linesQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["accounts", accountId, "lines"],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/v1/accounts/{accountId}/lines", {
          params: { path: { accountId } },
          signal,
        }),
      ),
  });

/** Whether the owner can buy one more slot of `feature` now: open, priced, payments open, a healthy plan. */
export const lineOnSale = (lines: Lines | undefined, feature: LineFeature): boolean =>
  !!lines &&
  lines.open &&
  lines.paymentsOpen &&
  lines.offers.some(
    (offer) => offer.feature === feature && offer.unavailable === null && offer.charge !== null,
  );
