import { queryOptions, useQuery } from "@tanstack/react-query";
import { getVideoOptions } from "./video.service";

/**
 * What a video can be asked with now (videos.md, The ask and Sound), read once for every place that
 * edits a storyboard: the studio's form, a plan's line, a chat's card and the change of a video's
 * sound. No markup.
 */
export const videoOptionsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "team", "video", "options"],
    queryFn: ({ signal }) => getVideoOptions(workspaceId, signal),
    // Staff may change the model in use, or switch videos off: asked again each time the form opens.
    staleTime: 0,
  });

/**
 * What a video can be asked with now, for a place that edits a storyboard without asking for the
 * video itself (a plan's line, a chat's card): which sound can be made, the voices, how long a
 * script may be. Undefined while it is read or when it could not be: the editor then offers the
 * choices without them, and the API checks. No markup.
 */
export const useVideoOptions = (workspaceId: string) => useQuery(videoOptionsQuery(workspaceId)).data;
