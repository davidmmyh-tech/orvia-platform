import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { planQuery, planRefreshMs } from "../../shared/plan-queries";
import { taskListQuery } from "../../shared/task-queries";
import type { TaskGroup } from "../../shared/task.service";

const GROUPS = ["needs_you", "working", "done"] as const satisfies readonly TaskGroup[];

/**
 * One campaign's work, for its page (plan-and-tasks.md, Tasks): its plan's state (`plan_get`) and,
 * once the plan is approved and tasks exist, the campaign's tasks in the API's own three groups
 * (`task_list` with `campaignId`): what waits for the person, what is being made, what is done.
 * Which task is in which group, and how many wait, are the API's answers; nothing is worked out
 * here. The groups are read again at the plan's pace, and once more whenever the plan itself is
 * seen to change: the plan stops asking once nothing can move, and the groups must not be left
 * with what they read just before the last move. No markup.
 */
export function useCampaignWork(workspaceId: string, campaignId: string) {
  const queryClient = useQueryClient();
  const plan = useQuery(planQuery(workspaceId, campaignId));
  const planNow = plan.data;
  const approved = planNow?.status === "approved";
  useEffect(() => {
    if (planNow?.status !== "approved") return;
    // A read already on its way may be from before the change: it is dropped for a new one.
    for (const group of GROUPS) void queryClient.refetchQueries({ queryKey: taskListQuery(workspaceId, { group, campaignId }).queryKey, exact: true });
  }, [planNow, queryClient, workspaceId, campaignId]);
  const [waiting, working, done] = useQueries({
    queries: GROUPS.map((group) => ({
      ...taskListQuery(workspaceId, { group, campaignId }),
      enabled: approved,
      refetchInterval: () => planRefreshMs(plan.data),
    })),
  });
  const groups = [waiting!, working!, done!];
  return {
    plan,
    waiting: waiting!,
    working: working!,
    done: done!,
    /** The groups' first read is still on its way. */
    tasksPending: approved && groups.some((group) => group.isPending),
    /** The first group that did not load, to say why. */
    tasksError: groups.find((group) => group.isError)?.error ?? null,
    /** Reads again the groups that did not load. */
    retryTasks: () => {
      for (const group of groups) if (group.isError) void group.refetch();
    },
  };
}
