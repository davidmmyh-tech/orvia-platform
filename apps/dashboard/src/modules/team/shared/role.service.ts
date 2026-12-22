import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";
import type { RoleId } from "./team.service";

/** API calls for one role of the team (team-roles.md): its work. */

export type RoleOutputs = components["schemas"]["RoleOutputsDto"];

/** A role's tasks with their latest drafts: only those in review, or every one but the cancelled. */
export async function listRoleOutputs(workspaceId: string, roleId: RoleId, toReview: boolean, signal?: AbortSignal): Promise<RoleOutputs> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/roles/{roleId}/outputs", { params: { path: { workspaceId, roleId }, query: toReview ? { status: "in_review" } : {} }, signal }));
}
