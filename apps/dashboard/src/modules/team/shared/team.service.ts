import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the team module. Hooks and queries call these, never `api` directly. */

export type Team = components["schemas"]["TeamDto"];
export type TeamRole = components["schemas"]["TeamRoleDto"];
export type RoleId = components["schemas"]["RoleId"];

export async function getTeam(workspaceId: string, signal?: AbortSignal): Promise<Team> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/team", {
      params: { path: { workspaceId } },
      signal,
    }),
  );
}

/** Approves the role's drafts as soon as they are ready, or stops it (team-roles.md, Auto-approve). The owner and admins. */
export async function setAutoApprove(workspaceId: string, roleId: RoleId, on: boolean): Promise<TeamRole> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/team/roles/{roleId}/auto-approve", { params: { path: { workspaceId, roleId } }, body: { on } }));
}
