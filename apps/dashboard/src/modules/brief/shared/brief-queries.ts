import { queryOptions } from "@tanstack/react-query";
import { getBrief } from "./brief.service";

export const briefQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "brief"],
    queryFn: ({ signal }) => getBrief(workspaceId, signal),
  });
