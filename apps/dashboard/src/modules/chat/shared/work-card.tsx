import { DraftReviewCard } from "@/modules/catalog";
import { FillReviewCard, PageReviewCard } from "@/modules/site";
import { CampaignReviewCard, TaskReviewCard } from "@/modules/team";

/** What a card shows: a campaign's plan and work, one piece of the team's work, a drafted product, a run on the store's site, a store page. */
export type WorkKind = "campaign" | "task" | "product_draft" | "site_fill" | "page";

/**
 * The review card of one piece of work, drawn by the module that makes it (ai-and-chat.md,
 * Reviewing in the chat). The one place the chat knows which card is whose: a chat's proposal and
 * what waits for the person show the same ones. `onReplaced`: asking for changes started another
 * run in this one's place, so whoever named it reads its name again.
 */
export function WorkCard({ workspaceId, kind, id, onReplaced }: { workspaceId: string; kind: WorkKind; id: string; onReplaced?: () => void }) {
  if (kind === "campaign") return <CampaignReviewCard workspaceId={workspaceId} campaignId={id} />;
  if (kind === "product_draft") return <DraftReviewCard workspaceId={workspaceId} draftId={id} />;
  if (kind === "site_fill") return <FillReviewCard workspaceId={workspaceId} fillId={id} onReplaced={onReplaced} />;
  if (kind === "page") return <PageReviewCard workspaceId={workspaceId} pageId={id} />;
  return <TaskReviewCard workspaceId={workspaceId} taskId={id} />;
}
