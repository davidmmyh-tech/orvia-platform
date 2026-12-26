import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API call for what can be put on a picture or a video (ai-media.md, What goes on). */

export type PutOnOptions = components["schemas"]["PutOnOptionsDto"];

export async function getPutOnOptions(workspaceId: string, signal?: AbortSignal): Promise<PutOnOptions> {
  return unwrap(await api.GET("/v1/workspaces/{workspaceId}/team/put-on/options", { params: { path: { workspaceId } }, signal }));
}
