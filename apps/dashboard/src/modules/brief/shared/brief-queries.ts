/** The brief's reads, with their cache keys. */
import { queryOptions } from "@tanstack/react-query";
import { getBrief, getBusinessDetails } from "./brief.service";

export const briefQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "brief"],
    queryFn: ({ signal }) => getBrief(workspaceId, signal),
  });

/** The business's details (business-details.md): its own read, apart from the brief's. */
export const businessDetailsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "business-details"],
    queryFn: ({ signal }) => getBusinessDetails(workspaceId, signal),
  });
