import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { receiptQuery, refreshBilling } from "../../shared/billing-queries";

/** How often a pending payment is asked about, and for how long, after the owner comes back from paying. */
export const PENDING_POLL_MS = 5_000;
export const PENDING_POLL_TIMES = 36;

/**
 * One payment, asked about again while it is pending (each read has the API check with the provider),
 * for a few minutes. Once it settles, the rest of billing is read again: the plan may have changed.
 */
export function useReceipt(accountId: string, paymentId: string) {
  const queryClient = useQueryClient();
  const options = receiptQuery(accountId, paymentId);
  const receipt = useQuery({
    ...options,
    refetchInterval: (query) =>
      query.state.data?.status === "pending" && query.state.dataUpdateCount < PENDING_POLL_TIMES ? PENDING_POLL_MS : false,
  });
  const status = receipt.data?.status;
  const wasPending = useRef(false);
  useEffect(() => {
    if (status === "pending") wasPending.current = true;
    else if (status && wasPending.current) {
      wasPending.current = false;
      void refreshBilling(accountId);
    }
  }, [accountId, status]);
  // Read on each render, which every answer causes.
  const reads = queryClient.getQueryState(options.queryKey)?.dataUpdateCount ?? 0;
  const stillWaiting = status === "pending" && reads >= PENDING_POLL_TIMES;
  return { receipt, stillWaiting };
}
