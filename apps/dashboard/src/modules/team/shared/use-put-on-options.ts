import { queryOptions, useQuery } from "@tanstack/react-query";
import { getPutOnOptions } from "./put-on.service";

/**
 * What this workspace has to put on a picture or a video now (ai-media.md, What goes on): read
 * once for every place that chooses or shows it (a plan's line, a chat's card, the video studio,
 * a draft in review). The API's answer is the only source: nothing is worked out here. No markup.
 */
export const putOnOptionsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team", "put-on", "options"],
    queryFn: ({ signal }) => getPutOnOptions(workspaceId, signal),
    // The store's prices, discounts and address change elsewhere: asked again each time a form opens.
    staleTime: 0,
  });

/** The query itself, for a place that shows its loading and its failure. */
export const usePutOnOptions = (workspaceId: string) => useQuery(putOnOptionsQuery(workspaceId));
