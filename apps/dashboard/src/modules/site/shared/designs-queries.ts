/** A store's custom design requests: the read with its cache key (sites/custom-designs.md). */
import { queryOptions } from "@tanstack/react-query";
import { listDesigns } from "./designs.service";
import { storeKey } from "./site-queries";

export const designsKey = (workspaceId: string) => [...storeKey(workspaceId), "designs"] as const;

export const designsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: designsKey(workspaceId),
    queryFn: ({ signal }) => listDesigns(workspaceId, signal),
  });
