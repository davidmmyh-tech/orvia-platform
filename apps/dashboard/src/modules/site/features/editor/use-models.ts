/**
 * The 3D models a model setting can name (sites/editor.md, "A 3D model"): the workspace's ready
 * models the team made, newest first. The API checks the chosen one again when it is saved.
 */
import { queryOptions, useQuery } from "@tanstack/react-query";
import { filesKey } from "@/lib/files/files-queries";
import { listFiles } from "@/lib/files/files.service";

export const modelsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: [...filesKey(workspaceId), "models"],
    queryFn: ({ signal }) => listFiles(workspaceId, { kind: "generated_model" }, signal),
  });

export function useModels(workspaceId: string) {
  return useQuery(modelsQuery(workspaceId));
}
