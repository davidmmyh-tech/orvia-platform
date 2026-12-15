import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { cancelTeamTask, retryTeamTask, type TeamTasks, teamTasksQuery } from "../../shared/team-tasks.service";

/**
 * The team's tasks for staff (plan-and-tasks.md): reading them, running one again and cancelling
 * one. Each change answers the whole view, which is shown as saved. No markup.
 */
export function useTeamTasks() {
  const queryClient = useQueryClient();
  const tasks = useQuery(teamTasksQuery);
  const show = (saved: TeamTasks) => queryClient.setQueryData(teamTasksQuery.queryKey, saved);
  const retry = useMutation({ mutationFn: retryTeamTask, onSuccess: show });
  const cancel = useMutation({ mutationFn: cancelTeamTask, onSuccess: show });
  return {
    tasks,
    /** The task being queued again now. */
    retrying: retry.isPending ? retry.variables : null,
    retry: (taskId: string) => {
      cancel.reset();
      retry.mutate(taskId);
    },
    cancel,
    /** Why the last "Run again" was refused. */
    retryError: retry.error,
  };
}
