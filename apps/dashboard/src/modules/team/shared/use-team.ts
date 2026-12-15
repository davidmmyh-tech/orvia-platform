import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { teamQuery } from "./team-queries";
import { hireRole, letRoleGo, type RoleId } from "./team.service";

/**
 * A workspace's team (team-roles.md): its roles, and hiring or letting one go. The API answers
 * the whole team after each change, so the page shows what was saved. Used by the room and by
 * the list that stands in for it. No markup.
 */
export function useTeam(workspaceId: string) {
  const queryClient = useQueryClient();
  const team = useQuery(teamQuery(workspaceId));
  const change = useMutation({
    mutationFn: ({ roleId, hire }: { roleId: RoleId; hire: boolean }) =>
      hire ? hireRole(workspaceId, roleId) : letRoleGo(workspaceId, roleId),
    onSuccess: (saved) => queryClient.setQueryData(teamQuery(workspaceId).queryKey, saved),
  });
  return {
    team,
    hire: (roleId: RoleId) => change.mutate({ roleId, hire: true }),
    letGo: (roleId: RoleId) => change.mutate({ roleId, hire: false }),
    /** The role being hired or let go now. */
    changing: change.isPending ? change.variables.roleId : null,
    /** An errorCode to show, when the last change failed. */
    error: change.error
      ? change.error instanceof ApiError
        ? change.error.errorCode
        : "unknown"
      : null,
  };
}
