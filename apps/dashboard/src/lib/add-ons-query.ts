import type { components } from "@orvistra/api-client";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./api";
import { lineOnSale, linesQuery } from "./lines-query";

export type AddOns = components["schemas"]["AddOnsDto"];
type LimitFeature = components["schemas"]["LimitFeature"];

/**
 * What the account can add to its plan, at its region's prices, and what it bought. Here, not in
 * billing, because "Buy more" across the app asks whether there is anything to buy.
 */
export const addOnsQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["accounts", accountId, "add-ons"],
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/v1/accounts/{accountId}/add-ons", {
          params: { path: { accountId } },
          signal,
        }),
      ),
  });

/** Whether the owner can buy more of `feature` now: on sale, priced, and payments open. */
export const onSale = (addOns: AddOns | undefined, feature: LimitFeature): boolean =>
  !!addOns &&
  addOns.open &&
  addOns.paymentsOpen &&
  addOns.offers.some(
    (offer) => offer.feature === feature && offer.unavailable === null && offer.unitPrice !== null,
  );

/**
 * For "Buy more": whether `feature` is on sale to this account. Asked only when `enabled` (the
 * owner, at a limit); true until it is known, so the button does not flicker off and on.
 */
export function useOnSale(accountId: string, feature: LimitFeature, enabled: boolean): boolean {
  // A workspace is not an add-on: one more is a slot, a renewing line (billing/renewing-lines.md).
  const slot = feature === "workspaces";
  const addOns = useQuery({ ...addOnsQuery(accountId), enabled: enabled && !slot });
  const lines = useQuery({ ...linesQuery(accountId), enabled: enabled && slot });
  if (!enabled || (slot ? lines.isPending : addOns.isPending)) return true;
  return slot ? lineOnSale(lines.data, "workspaces") : onSale(addOns.data, feature);
}
