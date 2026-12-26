import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls for one task's work (plan-and-tasks.md, Reviewing a draft): reading its draft, approving it, asking for changes. */

export type TaskWork = components["schemas"]["TaskWorkDto"];

const forTask = (workspaceId: string, taskId: string) => ({ params: { path: { workspaceId, taskId } } });

export async function getTaskWork(workspaceId: string, taskId: string, signal?: AbortSignal): Promise<TaskWork> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/tasks/{taskId}", { ...forTask(workspaceId, taskId), signal }));
}

export type TaskApproval = components["schemas"]["TaskApprovalDto"];

/** What approving the draft in review would do, asked before the person decides: nothing changes. The clock is the person's, as in approving. */
export async function getTaskApproval(workspaceId: string, taskId: string, signal?: AbortSignal): Promise<TaskApproval> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/tasks/{taskId}/approval", { params: { path: { workspaceId, taskId }, query: { utcOffsetMinutes: new Date().getTimezoneOffset() } }, signal }));
}

export async function approveTask(workspaceId: string, taskId: string): Promise<TaskWork> {
  // The person's clock: when this approval creates the campaign, its posts are scheduled on it.
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/team/tasks/{taskId}/approve", { ...forTask(workspaceId, taskId), body: { utcOffsetMinutes: new Date().getTimezoneOffset() } }));
}

const post = async (workspaceId: string, taskId: string, what: "retry" | "discard"): Promise<TaskWork> =>
  unwrap(await api.POST(`/v1/workspaces/{workspaceId}/team/tasks/{taskId}/${what}`, forTask(workspaceId, taskId)));

/** Another preview of a 3D model, in place of the one in review. With a note, the product is drawn again with that change first. */
export async function previewAgain(workspaceId: string, taskId: string, note: string): Promise<TaskWork> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/team/tasks/{taskId}/again", { ...forTask(workspaceId, taskId), body: note ? { note } : {} }));
}
/** Runs again work asked for directly that failed. */
export const retryOwnTask = (workspaceId: string, taskId: string) => post(workspaceId, taskId, "retry");
/** Drops work asked for directly, whatever it made. */
export const discardTask = (workspaceId: string, taskId: string) => post(workspaceId, taskId, "discard");

/** Sends a draft back with a note. With `picture` (its place in the set, from 1), only that picture of a Designer's set is made again. */
export async function askTaskChanges(workspaceId: string, taskId: string, note: string, picture?: number): Promise<TaskWork> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/team/tasks/{taskId}/changes", { ...forTask(workspaceId, taskId), body: { note, picture } }));
}

export type TaskList = components["schemas"]["TaskListDto"];
export type TaskGroup = components["schemas"]["TaskGroup"];

/** Every task of the workspace: what needs you first, then what is being made, then done (plan-and-tasks.md, Tasks). */
export async function listTasks(workspaceId: string, query: { group?: TaskGroup; role?: components["schemas"]["RoleId"]; campaignId?: string; chatId?: string }, signal?: AbortSignal): Promise<TaskList> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/tasks", { params: { path: { workspaceId }, query }, signal }));
}
