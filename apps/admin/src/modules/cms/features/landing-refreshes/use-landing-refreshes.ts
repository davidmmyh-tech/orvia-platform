import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { refreshesQuery } from "../../shared/cms-queries";
import { retryRefresh } from "../../shared/cms.service";

/** Recent landing refreshes, followed while one runs, and retrying a failed one. No markup. */
export function useLandingRefreshes() {
  const refreshes = useQuery(refreshesQuery);
  const retry = useMutation({
    mutationFn: (refreshId: string) => retryRefresh(refreshId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: refreshesQuery.queryKey }),
  });

  return {
    refreshes,
    retry: (refreshId: string) => retry.mutate(refreshId),
    retryingId: retry.isPending ? retry.variables : null,
    retryError: retry.error,
  };
}
