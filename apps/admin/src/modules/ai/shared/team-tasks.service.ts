import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

export type TeamTasks = components["schemas"]["TeamTasksDto"];
export type TeamTask = components["schemas"]["TeamTaskDto"];
export type TaskStatus = components["schemas"]["TaskStatus"];
export type TaskError = components["schemas"]["TaskError"];
export type RoleId = components["schemas"]["RoleId"];

/** The team's tasks (plan-and-tasks.md): numbers, and the tasks that need someone. Never a task's text. */
export async function getTeamTasks(signal?: AbortSignal): Promise<TeamTasks> {
  return unwrap(await api.GET("/v1/admin/team-tasks", { signal }));
}

/** Puts a failed or stuck task back in the queue. */
export async function retryTeamTask(taskId: string): Promise<TeamTasks> {
  return unwrap(await api.POST("/v1/admin/team-tasks/{taskId}/retry", { params: { path: { taskId } } }));
}

/** Cancels a task that has not ended, and the tasks waiting for it. */
export async function cancelTeamTask(taskId: string): Promise<TeamTasks> {
  return unwrap(await api.POST("/v1/admin/team-tasks/{taskId}/cancel", { params: { path: { taskId } } }));
}

export const teamTasksQuery = queryOptions({
  queryKey: ["team-tasks"],
  queryFn: ({ signal }) => getTeamTasks(signal),
});
