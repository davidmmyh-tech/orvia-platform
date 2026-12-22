import { queryOptions } from "@tanstack/react-query";
import { getTaskWork, listTasks, type TaskGroup, type TaskWork } from "./task.service";
import type { RoleId } from "./team.service";

/** How often work is read again while the team is on it. */
export const WORK_REFRESH_MS = 5_000;
/** The worker will move it without the person doing anything. */
export const isMoving = (status: TaskWork["status"]) => status === "working" || status === "queued" || status === "changes_requested";

/** One task with its latest draft, with its cache key (under the workspace's team, so a review refreshes it with the rest). */
export const taskWorkQuery = (workspaceId: string, taskId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team", "tasks", taskId],
    queryFn: ({ signal }) => getTaskWork(workspaceId, taskId, signal),
    staleTime: 0,
    refetchInterval: (query) => (query.state.data && isMoving(query.state.data.status) ? WORK_REFRESH_MS : false),
  });

/** The workspace's tasks for these filters, under the team's key so a review refreshes it; read again while some are moving. */
export const taskListQuery = (workspaceId: string, filters: { group?: TaskGroup; role?: RoleId }) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team", "tasks", "list", filters],
    queryFn: ({ signal }) => listTasks(workspaceId, filters, signal),
    refetchInterval: (query) => (query.state.data?.items.some((task) => isMoving(task.status)) ? WORK_REFRESH_MS : false),
  });
