import { queryOptions } from "@tanstack/react-query";
import { myFeedback, type OutputKind } from "./feedback.service";

/** The caller's own rating of one output, read when the output is shown. It changes only by the caller's own rating, which writes it here. */
export const myFeedbackQuery = (workspaceId: string, kind: OutputKind, outputId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "feedback", kind, outputId] as const,
    queryFn: async ({ signal }) => (await myFeedback(workspaceId, kind, [outputId], signal)).get(outputId) ?? null,
    staleTime: Infinity,
  });
