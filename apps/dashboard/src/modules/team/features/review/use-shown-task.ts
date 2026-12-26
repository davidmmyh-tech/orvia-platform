import { useQuery } from "@tanstack/react-query";
import { taskApprovalQuery, taskListQuery, taskWorkQuery } from "../../shared/task-queries";

/**
 * A task as a card in the chat shows it (ai-and-chat.md, Reviewing in the chat): from the
 * workspace's list, which the shell already reads again as work moves (TaskToasts), so a card adds
 * no reading of its own; a task the list no longer shows (an old one, a discarded one) is read
 * alone. No markup.
 */
export function useShownTask(workspaceId: string, taskId: string) {
  const list = useQuery({ ...taskListQuery(workspaceId, {}), refetchInterval: false });
  const listed = list.data?.items.find((task) => task.taskId === taskId);
  const alone = useQuery({ ...taskWorkQuery(workspaceId, taskId), enabled: !list.isPending && !listed });
  return { work: listed ?? alone.data, error: listed ? null : alone.error, retry: () => void alone.refetch() };
}

/** What approving the draft in review would do; nothing is asked for one that is not. The version makes a new draft a new question. */
export function useTaskApproval(workspaceId: string, taskId: string, version: number | null) {
  return useQuery({ ...taskApprovalQuery(workspaceId, taskId, version ?? 0), enabled: version !== null });
}
