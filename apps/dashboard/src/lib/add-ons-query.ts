import type { components } from "@orvia/api-client";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./api";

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
  const addOns = useQuery({ ...addOnsQuery(accountId), enabled });
  if (!enabled || addOns.isPending) return true;
  return onSale(addOns.data, feature);
}
