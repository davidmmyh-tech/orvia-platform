/** The read of a workspace's own skills, with its cache key (docs/features/skills.md). */
import { queryOptions } from "@tanstack/react-query";
import { getSkills } from "./skills.service";

/** A workspace's own skills, with their cache key. */
export const skillsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team", "skills"],
    queryFn: ({ signal }) => getSkills(workspaceId, signal),
  });
