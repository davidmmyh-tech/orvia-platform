import { ApiError } from "@orvistra/api-client";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { refreshBilling } from "../../shared/billing-queries";
import {
  scheduleChange,
  startSubscription,
  type Subscription,
  type SubscriptionChoice,
} from "../../shared/billing.service";

/** The package and period; a first purchase can add slots and say which workspaces to keep. */
type Choice = SubscriptionChoice;

/**
 * Subscribing, or switching at the next renewal when a plan is live. Waits for the API.
 * One start key per attempt: a retry after a lost answer never charges twice. No markup.
 */
export function useSubscribe(
  accountId: string,
  switching: boolean,
  onDone: (subscription: Subscription) => void,
) {
  const [startKey, setStartKey] = useState(() => crypto.randomUUID());
  const mutation = useMutation({
    mutationFn: (choice: Choice) =>
      switching
        ? scheduleChange(accountId, { packageId: choice.packageId, period: choice.period })
        : startSubscription(accountId, { ...choice, startKey }),
    onSuccess: async (subscription) => {
      // A provider with a payment page sends the owner there; it comes back to billing.
      if (subscription.checkoutUrl) {
        window.location.assign(subscription.checkoutUrl);
        return;
      }
      await refreshBilling(accountId);
      onDone(subscription);
    },
    // That payment is over: paying again is a new attempt with its own key. Any other error keeps
    // the key, so a retry after a lost answer is still the same purchase.
    onError: (error) => {
      if (error instanceof ApiError && error.errorCode === "payment_failed") setStartKey(crypto.randomUUID());
    },
  });
  const reset = () => {
    mutation.reset();
    setStartKey(crypto.randomUUID());
  };
  return {
    submit: (choice: Choice) => mutation.mutate(choice),
    pending: mutation.isPending,
    error: mutation.error,
    reset,
  };
}
