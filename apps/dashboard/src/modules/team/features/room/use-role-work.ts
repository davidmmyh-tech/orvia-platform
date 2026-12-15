import { useQuery } from "@tanstack/react-query";
import { roleOutputsQuery } from "../../shared/role-queries";
import type { RoleId } from "../../shared/team.service";

/** What one role made (team-roles.md, Talking to a role): the drafts that wait for a person's review. No markup. */
export function useRoleWork(workspaceId: string, roleId: RoleId) {
  return useQuery(roleOutputsQuery(workspaceId, roleId, true));
}
