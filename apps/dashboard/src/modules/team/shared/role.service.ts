import type { components } from "@orvistra/api-client";
import { api, ApiError, unwrap } from "@/lib/api";
import { readEvents } from "@/lib/sse";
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

/**
 * Asks a role and reads its answer as it is written: `onText` gets each piece, and the saved
 * question and answer come back at the end. A refusal before the stream throws an ApiError, like
 * any call; so does an answer that never came (nothing was saved, and the question can be asked again).
 */
export async function askRole(workspaceId: string, roleId: RoleId, content: string, campaignId: string | null, onText: (text: string) => void): Promise<RoleChatExchange> {
  const result = await api.POST("/v1/workspaces/{workspaceId}/team/roles/{roleId}/chat", {
    params: { path: { workspaceId, roleId } },
    body: campaignId ? { content, campaignId } : { content },
    parseAs: "stream",
  });
  if (!result.response.ok || !result.response.body) unwrap(result);
  let done: RoleChatExchange | null = null;
  let failed: string | null = null;
  await readEvents(result.response, (event, data) => {
    if (event === "text") onText((data as { text: string }).text);
    if (event === "done") done = data as RoleChatExchange;
    if (event === "failed") failed = (data as { errorCode: string }).errorCode;
  });
  // A stream that ended with neither was cut on its way: the same to the person as no answer.
  if (!done) throw new ApiError(503, failed ?? "ai_unavailable");
  return done;
}

/** A role's tasks with their latest drafts: only those in review, or every one but the cancelled. */
export async function listRoleOutputs(workspaceId: string, roleId: RoleId, toReview: boolean, signal?: AbortSignal): Promise<RoleOutputs> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/roles/{roleId}/outputs", { params: { path: { workspaceId, roleId }, query: toReview ? { status: "in_review" } : {} }, signal }));
}
