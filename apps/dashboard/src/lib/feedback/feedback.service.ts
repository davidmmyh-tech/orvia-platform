/** Rating what the team writes or makes (output-feedback.md): the API calls. */
import type { components } from "@orvistra/api-client";
import { unwrap } from "@orvistra/api-client";
import { api } from "@/lib/api";

export type OutputKind = components["schemas"]["OutputKind"];
export type OutputFeedback = components["schemas"]["OutputFeedbackDto"];
export type FeedbackReason = components["schemas"]["FeedbackReason"];
export type FeedbackBody = components["schemas"]["GiveOutputFeedbackDto"];

/** The caller's one feedback item on the output: sending again replaces it. */
export async function rateOutput(workspaceId: string, kind: OutputKind, outputId: string, body: FeedbackBody): Promise<OutputFeedback> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/feedback/{kind}/{outputId}", { params: { path: { workspaceId, kind, outputId } }, body }));
}

/** The caller's own feedback on these outputs of one kind, by output id; an output they did not rate is not there. */
export async function myFeedback(workspaceId: string, kind: OutputKind, ids: readonly string[], signal?: AbortSignal): Promise<Map<string, OutputFeedback>> {
  const { items } = unwrap(await api.GET("/v1/workspaces/{workspaceId}/feedback/{kind}", { params: { path: { workspaceId, kind }, query: { ids: ids.join(",") as unknown as string[] } }, signal }));
  return new Map(items.map(({ outputId, ...feedback }) => [outputId, feedback]));
}
