import { useMutation, useQueryClient } from "@tanstack/react-query";
import { workEnded } from "@/lib/flow/work-ended";
import { waitingKey } from "@/lib/review/waiting-key";
import { planQuery } from "./plan-queries";
import { approvePlan, draftPlan, type Plan } from "./plan.service";

/**
 * The two answers to a campaign's draft plan, wherever it is read (plan-and-tasks.md): asking the
 * Team chat for it again (`note`: what to change) and approving it. Each answers the whole plan,
 * which is shown as saved. Approving starts tasks, so the team's work is read again: it is told
 * and counted at once. A plan written again used credits: those left are read again. No markup.
 */
export function usePlanAnswers(workspaceId: string, campaignId: string) {
  const queryClient = useQueryClient();
  const show = (saved: Plan) => {
    queryClient.setQueryData(planQuery(workspaceId, campaignId).queryKey, saved);
    // The campaign's credits and state follow its plan.
    void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "campaigns"], exact: false, predicate: (query) => query.queryKey.at(-1) !== "plan" });
    void queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId, "team"] });
    void queryClient.invalidateQueries({ queryKey: waitingKey(workspaceId) });
  };
  return {
    show,
    draft: useMutation({
      mutationFn: (note: string) => draftPlan(workspaceId, campaignId, note),
      onSuccess: (saved) => {
        show(saved);
        workEnded(queryClient, workspaceId);
      },
    }),
    approve: useMutation({ mutationFn: () => approvePlan(workspaceId, campaignId), onSuccess: show }),
  };
}
