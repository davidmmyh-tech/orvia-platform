import type { CampaignStyle } from "./campaign-styles";
import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls for a campaign's plan (plan-and-tasks.md). Hooks and queries call these, never `api` directly. */

export type Plan = components["schemas"]["PlanDto"];
export type PlanTask = components["schemas"]["PlanTaskDto"];
export type TaskStatus = components["schemas"]["TaskStatus"];
export type TaskError = components["schemas"]["TaskError"];
type TaskBrief = components["schemas"]["TaskBriefDto"];

const at = (workspaceId: string, campaignId: string) => ({ params: { path: { workspaceId, campaignId } } });
const task = (workspaceId: string, campaignId: string, taskId: string) => ({
  params: { path: { workspaceId, campaignId, taskId } },
});

export async function getPlan(workspaceId: string, campaignId: string, signal?: AbortSignal): Promise<Plan> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan", {
      ...at(workspaceId, campaignId),
      signal,
    }),
  );
}

/** Asks the Team chat for a plan: one AI action, which can take a minute. */
/** A new plan, or with `note` the draft as it is changed by it. */
export async function draftPlan(workspaceId: string, campaignId: string, note = ""): Promise<Plan> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan", { ...at(workspaceId, campaignId), body: note.trim() ? { note: note.trim() } : {} }),
  );
}

/** Changes one line of a draft plan: its text, and with `brief` what was decided for it (an empty one clears it); left out, the brief stays as it is. */
export async function editPlanTask(workspaceId: string, campaignId: string, taskId: string, what: string, brief?: TaskBrief): Promise<Plan> {
  return unwrap(
    await api.PUT("/v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}", {
      ...task(workspaceId, campaignId, taskId),
      body: { what, ...(brief ? { brief } : {}) },
    }),
  );
}

/** Writes a draft plan's direction, and its look when given; empty clears it, and the next plan asked for writes one anew. */
export async function editPlanDirection(workspaceId: string, campaignId: string, direction: string, style?: CampaignStyle): Promise<Plan> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/direction", { ...at(workspaceId, campaignId), body: { direction, ...(style ? { style } : {}) } }));
}

export async function removePlanTask(workspaceId: string, campaignId: string, taskId: string): Promise<Plan> {
  return unwrap(
    await api.DELETE(
      "/v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}",
      task(workspaceId, campaignId, taskId),
    ),
  );
}

/** Puts a failed task back in the queue: its role tries again. */
export async function retryPlanTask(workspaceId: string, campaignId: string, taskId: string): Promise<Plan> {
  return unwrap(
    await api.POST(
      "/v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/tasks/{taskId}/retry",
      task(workspaceId, campaignId, taskId),
    ),
  );
}

export async function approvePlan(workspaceId: string, campaignId: string): Promise<Plan> {
  return unwrap(
    await api.POST(
      "/v1/workspaces/{workspaceId}/campaigns/{campaignId}/plan/approve",
      at(workspaceId, campaignId),
    ),
  );
}
