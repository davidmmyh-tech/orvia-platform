import { queryOptions } from "@tanstack/react-query";
import { getRoleChat, listRoleOutputs } from "./role.service";
import { isMoving, WORK_REFRESH_MS } from "./task-queries";
import type { RoleId } from "./team.service";

/** The reads for one role, with their cache keys: its conversation (general, or about a campaign) and its work (what needs review, or all of it). */
export const roleChatQuery = (workspaceId: string, roleId: RoleId, campaignId: string | null) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team", roleId, "chat", campaignId ?? "general"],
    queryFn: ({ signal }) => getRoleChat(workspaceId, roleId, campaignId, signal),
  });

export const roleOutputsQuery = (workspaceId: string, roleId: RoleId, toReview = false) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team", roleId, "outputs", toReview ? "to-review" : "all"],
    queryFn: ({ signal }) => listRoleOutputs(workspaceId, roleId, toReview, signal),
    // Work arrives while the page is open elsewhere: read it again each time it is opened.
    staleTime: 0,
    // The worker moves the tasks: the list follows while one is being made or in line.
    refetchInterval: (query) => (query.state.data?.outputs.some((output) => isMoving(output.status)) ? WORK_REFRESH_MS : false),
  });
