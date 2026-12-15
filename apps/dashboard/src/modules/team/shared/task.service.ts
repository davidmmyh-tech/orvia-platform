import type { components } from "@orvia/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls for one task's work (plan-and-tasks.md, Reviewing a draft): reading its draft, approving it, asking for changes. */

export type TaskWork = components["schemas"]["TaskWorkDto"];

const forTask = (workspaceId: string, taskId: string) => ({ params: { path: { workspaceId, taskId } } });

export async function getTaskWork(workspaceId: string, taskId: string, signal?: AbortSignal): Promise<TaskWork> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/tasks/{taskId}", { ...forTask(workspaceId, taskId), signal }));
}

export async function approveTask(workspaceId: string, taskId: string): Promise<TaskWork> {
  // The person's clock: when this approval creates the campaign, its posts are scheduled on it.
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/team/tasks/{taskId}/approve", { ...forTask(workspaceId, taskId), body: { utcOffsetMinutes: new Date().getTimezoneOffset() } }));
}

export async function askTaskChanges(workspaceId: string, taskId: string, note: string): Promise<TaskWork> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/team/tasks/{taskId}/changes", { ...forTask(workspaceId, taskId), body: { note } }));
}
