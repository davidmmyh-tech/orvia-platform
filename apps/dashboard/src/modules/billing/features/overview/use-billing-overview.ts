import { useMutation, useQuery } from "@tanstack/react-query";
import {
  packagesQuery,
  refreshBilling,
  subscriptionQuery,
  usageQuery,
} from "../../shared/billing-queries";
import {
  cancelSubscription,
  clearScheduledChange,
  resumeSubscription,
} from "../../shared/billing.service";

/** The account's plan and usage, and the owner's changes to it: cancel, resume, undo a scheduled change. Each waits for the API. No markup. */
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
  const undoChange = useMutation({
    mutationFn: () => clearScheduledChange(accountId),
    onSuccess: refresh,
  });
  const nameOf = (packageId: string) =>
    packages.data?.packages.find((p) => p.id === packageId)?.name;
  return { state, usage, cancel, resume, undoChange, nameOf };
}
