import { queryOptions } from "@tanstack/react-query";
import { WORK_REFRESH_MS } from "./task-queries";
import { getTeam } from "./team.service";

/** The team's read, with its cache key: a workspace's roles, which are hired and where each one's tasks are. */
export const teamQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team"],
    queryFn: ({ signal }) => getTeam(workspaceId, signal),
    // Work moves while the room is open: the counts follow while anyone is working or has work in line.
    refetchInterval: (query) => (query.state.data?.roles.some((role) => role.tasks.working + role.tasks.queued > 0) ? WORK_REFRESH_MS : false),
  });
