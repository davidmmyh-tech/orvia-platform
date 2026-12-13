import { useQuery } from "@tanstack/react-query";
import { addOnsQuery } from "../../shared/billing-queries";

/** What the account can add to its plan, and what it bought. No markup. */
export function useAddOns(accountId: string) {
  return useQuery(addOnsQuery(accountId));
}
