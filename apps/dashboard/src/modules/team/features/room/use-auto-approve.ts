import { optimisticUpdate } from "@orvistra/api-client/query";
import { useMutation } from "@tanstack/react-query";
import { teamQuery } from "../../shared/team-queries";
import { type RoleId, setAutoApprove, type Team } from "../../shared/team.service";

/** The team with one role's auto-approve changed: what the switch shows at once. Pure. */
export const withAutoApprove = (team: Team, roleId: RoleId, on: boolean): Team => ({ ...team, roles: team.roles.map((role) => (role.id === roleId ? { ...role, autoApprove: on } : role)) });

/** A role's auto-approve switch (team-roles.md, Auto-approve): shown at once, put back when the API refuses. No markup. */
export function useAutoApprove(workspaceId: string, roleId: RoleId) {
  const change = useMutation({
    mutationFn: (on: boolean) => setAutoApprove(workspaceId, roleId, on),
    ...optimisticUpdate<Team, boolean>({ queryKey: teamQuery(workspaceId).queryKey, apply: (team, on) => withAutoApprove(team, roleId, on) }),
  });
  return { set: (on: boolean) => change.mutate(on), pending: change.isPending, error: change.error };
}
