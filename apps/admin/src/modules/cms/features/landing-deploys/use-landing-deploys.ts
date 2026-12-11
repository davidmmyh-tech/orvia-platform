import { useMutation, useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { deploysQuery } from "../../shared/cms-queries";
import { retryDeploy } from "../../shared/cms.service";

/** Recent landing refreshes, followed while one runs, and retrying a failed one. No markup. */
export function useLandingDeploys() {
  const deploys = useQuery(deploysQuery);
  const retry = useMutation({
    mutationFn: (deployId: string) => retryDeploy(deployId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: deploysQuery.queryKey }),
  });

  return {
    deploys,
    retry: (deployId: string) => retry.mutate(deployId),
    retryingId: retry.isPending ? retry.variables : null,
    retryError: retry.error,
  };
}
