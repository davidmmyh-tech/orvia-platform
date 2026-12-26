import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { campaignQuery } from "@/modules/campaigns";
import { planQuery } from "../../shared/plan-queries";
import { taskListQuery } from "../../shared/task-queries";
import { usePlanAnswers } from "../../shared/use-plan-answers";

/**
 * A campaign as the chat's card shows it (ai-and-chat.md, Reviewing in the chat): its plan, and
 * once it is approved how each task stands. The plan is not read on a pace of its own here: the
 * shell reads the team's work again as it moves, and when that changes for this campaign the plan
 * is read once more. No markup.
 */
export function useCampaignReview(workspaceId: string, campaignId: string) {
  const plan = useQuery({ ...planQuery(workspaceId, campaignId), refetchInterval: false });
  const campaign = useQuery(campaignQuery(workspaceId, campaignId));
  const list = useQuery({ ...taskListQuery(workspaceId, {}), refetchInterval: false });
  /** How the campaign's tasks stand in the shared list, as one text to compare. */
  const stands =
    list.data?.items
      .flatMap((task) => (task.campaignId === campaignId ? [`${task.taskId}:${task.status}:${task.error ?? ""}`] : []))
      .sort()
      .join() ?? null;
  const seen = useRef<string | null>(null);
  const { refetch } = plan;
  useEffect(() => {
    if (stands === null) return;
    if (seen.current !== null && seen.current !== stands) void refetch();
    seen.current = stands;
  }, [stands, refetch]);
  // The other way round: a plan read after the list may be ahead of it, and the draft opened inside
  // is shown from the list. The list is read once more, so a row and its draft say the same.
  const { refetch: rereadList } = list;
  const ahead =
    plan.dataUpdatedAt > list.dataUpdatedAt && (list.data?.items.some((task) => plan.data?.tasks.some((planned) => planned.id === task.taskId && planned.status !== task.status)) ?? false);
  useEffect(() => {
    if (ahead) void rereadList();
  }, [ahead, rereadList]);
  return { plan, campaign, answers: usePlanAnswers(workspaceId, campaignId) };
}
