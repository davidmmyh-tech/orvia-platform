/** What approving a draft does (docs/features/plan-and-tasks.md, What approving does). Pure. */

export const APPROVAL_EFFECTS = ["full_model", "kept", "campaign_continues", "campaign_created", "campaign_done"] as const;
export type ApprovalEffect = (typeof APPROVAL_EFFECTS)[number];

/** `remaining`: the campaign's other work not approved yet. `created`: its posts were stored already, so approving something now adds to it. */
export function effectOf(task: { campaignId: string | null; preview: boolean; remaining: number; created: boolean }): ApprovalEffect {
  if (task.campaignId === null) return task.preview ? "full_model" : "kept";
  if (task.remaining > 0) return "campaign_continues";
  return task.created ? "campaign_done" : "campaign_created";
}
