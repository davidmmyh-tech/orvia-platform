import { useMutation, useQuery } from "@tanstack/react-query";
import {
  packagesQuery,
  refreshBilling,
  subscriptionQuery,
  usageQuery,
} from "../../shared/billing-queries";
import {
  cancelFirstPayment,
  cancelSubscription,
  clearScheduledChange,
  payNextPeriod,
  resumeSubscription,
} from "../../shared/billing.service";

/** The account's plan and usage, and the owner's actions on it: pay the next period, cancel, give up on a waiting first payment, resume, undo a scheduled change. Each waits for the API. No markup. */
export function useBillingOverview(accountId: string) {
  const state = useQuery(subscriptionQuery(accountId));
  const usage = useQuery(usageQuery(accountId));
  // Names a scheduled change's package; the subscription carries only its key.
  const packages = useQuery({
    ...packagesQuery,
    enabled: state.data?.subscription?.scheduledChange != null,
  });
  const refresh = () => refreshBilling(accountId);
  const cancel = useMutation({
    mutationFn: () => cancelSubscription(accountId),
    onSuccess: refresh,
  });
  const resume = useMutation({
    mutationFn: () => resumeSubscription(accountId),
    onSuccess: refresh,
  });
  // Paying opens the provider's page when it has one; the simulator confirms at once.
  const payNext = useMutation({
    mutationFn: () => payNextPeriod(accountId),
    onSuccess: async (subscription) => {
      if (subscription.checkoutUrl) {
        window.location.assign(subscription.checkoutUrl);
        return;
      }
      await refresh();
    },
  });
  // Closes the provider's page first; the plan then reads ended, or active if it was paid just before.
  const cancelPayment = useMutation({
    mutationFn: () => cancelFirstPayment(accountId),
    onSuccess: refresh,
  });
  const undoChange = useMutation({
    mutationFn: () => clearScheduledChange(accountId),
    onSuccess: refresh,
  });
  const nameOf = (packageId: string) =>
    packages.data?.packages.find((p) => p.id === packageId)?.name;
  return { state, usage, payNext, cancel, cancelPayment, resume, undoChange, nameOf };
}
