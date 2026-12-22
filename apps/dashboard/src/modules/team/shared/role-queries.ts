/** A role's work, read for its window and its history (team-roles.md): with its cache key, read again while the team is on it. */
import { queryOptions } from "@tanstack/react-query";
import { listRoleOutputs } from "./role.service";
import { isMoving, WORK_REFRESH_MS } from "./task-queries";
import type { RoleId } from "./team.service";

export const roleOutputsQuery = (workspaceId: string, roleId: RoleId, toReview = false) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team", roleId, "outputs", toReview ? "to-review" : "all"],
    queryFn: ({ signal }) => listRoleOutputs(workspaceId, roleId, toReview, signal),
    // Work arrives while the page is open elsewhere: read it again each time it is opened.
    staleTime: 0,
    // The worker moves the tasks: the list follows while one is being made or in line.
    refetchInterval: (query) => (query.state.data?.outputs.some((output) => isMoving(output.status)) ? WORK_REFRESH_MS : false),
  });
