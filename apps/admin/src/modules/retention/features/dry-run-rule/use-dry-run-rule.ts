import { useMutation } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { retentionQuery, retentionRunsQuery } from "../../shared/retention-queries";
import { dryRunRule } from "../../shared/retention.service";

/**
 * Counts what one rule would delete or clear now. Waits for the API: the count is the answer.
 * The rule list and the run history are refreshed when it is back.
 */
export function useDryRunRule(ruleId: string) {
  const dryRun = useMutation({
    mutationFn: () => dryRunRule(ruleId),
    onSettled: () =>
      Promise.all([queryClient.invalidateQueries({ queryKey: retentionQuery.queryKey }), queryClient.invalidateQueries({ queryKey: retentionRunsQuery.queryKey })]),
  });

  return { run: () => dryRun.mutate(), running: dryRun.isPending, result: dryRun.data ?? null, error: dryRun.error };
}
