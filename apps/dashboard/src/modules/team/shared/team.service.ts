import type { components } from "@orvia/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the team module. Hooks and queries call these, never `api` directly. */

export type Team = components["schemas"]["TeamDto"];
export type TeamRole = components["schemas"]["TeamRoleDto"];
export type RoleId = components["schemas"]["RoleId"];

const forRole = (workspaceId: string, roleId: RoleId) => ({
  params: { path: { workspaceId, roleId } },
});

export async function getTeam(workspaceId: string, signal?: AbortSignal): Promise<Team> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/team", {
      params: { path: { workspaceId } },
      signal,
    }),
  );
}

export async function hireRole(workspaceId: string, roleId: RoleId): Promise<Team> {
  return unwrap(
    await api.PUT("/v1/workspaces/{workspaceId}/team/roles/{roleId}", forRole(workspaceId, roleId)),
  );
}

export async function letRoleGo(workspaceId: string, roleId: RoleId): Promise<Team> {
  return unwrap(
    await api.DELETE(
      "/v1/workspaces/{workspaceId}/team/roles/{roleId}",
      forRole(workspaceId, roleId),
    ),
  );
}
