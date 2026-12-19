import { useQuery } from "@tanstack/react-query";
import type { components } from "@orvistra/api-client";
import { teamQuery } from "./team-queries";
import type { RoleId, TeamRole } from "./team.service";

export type RoleAbility = components["schemas"]["RoleAbility"];

/**
 * What a role can do is the API's to say (team-roles.md, The registry): a page asks this, and
 * never checks a role's id. False for a role that is not read yet.
 */
export const can = (role: Pick<TeamRole, "abilities"> | undefined, ability: RoleAbility): boolean => role?.abilities.includes(ability) ?? false;

/** One role of the workspace's team, from the team's read. Undefined while it loads, when it failed, or for an id the team has not. */
export function useTeamRole(workspaceId: string, roleId: RoleId): TeamRole | undefined {
  return useQuery({ ...teamQuery(workspaceId), select: (team) => team.roles.find((role) => role.id === roleId) }).data;
}
