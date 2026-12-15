import type { components } from "@orvia/api-client";
import { api, unwrap } from "@/lib/api";
import type { RoleId } from "./team.service";

/** API calls for working with one role alone (team-roles.md, Talking to a role): its conversation and its work. */

export type RoleChat = components["schemas"]["RoleChatDto"];
export type RoleChatMessage = components["schemas"]["RoleChatMessageDto"];
export type RoleChatExchange = components["schemas"]["RoleChatExchangeDto"];
export type RoleOutputs = components["schemas"]["RoleOutputsDto"];

/** The conversation with a role: about `campaignId`, or the general one when null. */
export async function getRoleChat(workspaceId: string, roleId: RoleId, campaignId: string | null, signal?: AbortSignal): Promise<RoleChat> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/team/roles/{roleId}/chat", {
      params: { path: { workspaceId, roleId }, query: campaignId ? { campaignId } : {} },
      signal,
    }),
  );
}

/** Asks and waits for the answer: both come back, saved. */
export async function askRole(workspaceId: string, roleId: RoleId, content: string, campaignId: string | null): Promise<RoleChatExchange> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/team/roles/{roleId}/chat", {
      params: { path: { workspaceId, roleId } },
      body: campaignId ? { content, campaignId } : { content },
    }),
  );
}

/** A role's tasks with their latest drafts: only those in review, or every one but the cancelled. */
export async function listRoleOutputs(workspaceId: string, roleId: RoleId, toReview: boolean, signal?: AbortSignal): Promise<RoleOutputs> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/roles/{roleId}/outputs", { params: { path: { workspaceId, roleId }, query: toReview ? { status: "in_review" } : {} }, signal }));
}
