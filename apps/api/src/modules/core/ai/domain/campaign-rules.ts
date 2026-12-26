/**
 * A campaign's own rules (docs/features/ai-and-chat.md, Campaigns): how long its goal may be and
 * the state it is in. What its chat is told and reads is in chat-rules.ts. Pure, so each rule is
 * tested alone.
 */

/** The longest goal a campaign is started with. */
export const MAX_GOAL_LENGTH = 500;

/**
 * A campaign's state (decided 2026-12-15), from what was done with it, never set by hand:
 * a draft while it is only a chat; being prepared once its plan is approved and its tasks are
 * with the team; created once every task that was not cancelled is approved.
 */
export const CAMPAIGN_STATES = ["draft", "preparing", "created"] as const;
export type CampaignState = (typeof CAMPAIGN_STATES)[number];
export function campaignStateOf(planApproved: boolean, taskStatuses: readonly string[]): CampaignState {
  if (!planApproved) return "draft";
  const live = taskStatuses.filter((status) => status !== "cancelled");
  return live.length > 0 && live.every((status) => status === "approved") ? "created" : "preparing";
}
