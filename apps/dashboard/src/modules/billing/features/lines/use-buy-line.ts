import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { refreshBilling } from "../../shared/billing-queries";
import { buyLine, type LineFeature } from "../../shared/billing.service";

/**
 * Buys one more slot and pays at once for the days left of the period. Waits for the API. One
 * purchase key per opened dialog: a retry after a lost answer never charges twice. No markup.
 */
export function useBuyLine(accountId: string, feature: LineFeature, onDone: () => void) {
  const [purchaseKey, setPurchaseKey] = useState(() => crypto.randomUUID());
  const mutation = useMutation({
    mutationFn: () => buyLine(accountId, { feature, purchaseKey }),
    onSuccess: async (purchase) => {
      // A provider with a payment page sends the owner there; it comes back to billing.
      if (purchase.checkoutUrl) {
        window.location.assign(purchase.checkoutUrl);
        return;
      }
      await refreshBilling(accountId);
      onDone();
    },
  });
  return {
    buy: () => mutation.mutate(),
    pending: mutation.isPending,
    error: mutation.error,
    reset: () => {
      mutation.reset();
      setPurchaseKey(crypto.randomUUID());
    },
  };
}
