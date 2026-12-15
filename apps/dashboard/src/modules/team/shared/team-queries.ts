import { queryOptions } from "@tanstack/react-query";
import { getTeam } from "./team.service";

/** The team's read, with its cache key: a workspace's roles and which are hired. */
export const teamQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team"],
    queryFn: ({ signal }) => getTeam(workspaceId, signal),
  });
