import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { alertsQuery } from "../../shared/alerts-query";
import { dismissAlert, type StaffAlert } from "../../shared/alerts.service";

/**
 * The open alerts, and dismissing one. Optimistic: the alert leaves at once and comes back if the
 * API refuses. A list that cannot be read shows nothing: the banner never blocks a page.
 */
export function useAlertBanner() {
  const alerts = useQuery(alertsQuery);
  const dismiss = useMutation({
    mutationFn: dismissAlert,
    onMutate: async (alertId) => {
      await queryClient.cancelQueries({ queryKey: alertsQuery.queryKey });
      const before = queryClient.getQueryData(alertsQuery.queryKey);
      queryClient.setQueryData(alertsQuery.queryKey, (list: StaffAlert[] | undefined) => list?.filter((alert) => alert.id !== alertId));
      return { before };
    },
    onError: (_error, _alertId, context) => queryClient.setQueryData(alertsQuery.queryKey, context?.before),
    onSettled: () => queryClient.invalidateQueries({ queryKey: alertsQuery.queryKey }),
  });
  return { alerts: alerts.data ?? [], dismiss: (alertId: string) => dismiss.mutate(alertId), error: dismiss.error };
}
