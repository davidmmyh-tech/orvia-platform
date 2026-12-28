import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@orvistra/ui/ui/accordion";
import { Badge } from "@orvistra/ui/ui/badge";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { ShowNewer } from "@/lib/review/review-card";
import { useLedTo } from "@/lib/review/review-place";
import { conversationQuery } from "../../shared/chat-queries";
import type { ChatProposalItem } from "../../shared/chat.service";
import { WorkCard, type WorkKind } from "../../shared/work-card";

/** Which card each kind of started work has. */
const CARDS = { campaign: "campaign", product_work: "task", video_work: "task", product_drafts: "product_draft", site_fill: "site_fill", page: "page" } as const satisfies Record<NonNullable<ChatProposalItem["target"]>, WorkKind>;

type StartedItem = ChatProposalItem & { target: NonNullable<ChatProposalItem["target"]> };
/** Whether a started item's work can be shown here: it says what it started. */
export const hasCards = (item: ChatProposalItem): item is StartedItem => item.state === "started" && item.target !== null && item.targetIds.length > 0;

/**
 * The work an item started, back in the chat that asked for it (ai-and-chat.md, Reviewing in the
 * chat): its card, which follows it from being made to its answer. Each new draft shows in the
 * same card, so a chat has one card per piece of work, where it was asked for last: work that a
 * later card changed is shown in that one, and here is only the way to it (`newest`). Several products are
 * a row each, the first open. `names`: what was asked for, in the same order.
 */
export function StartedWork({ workspaceId, conversationId, proposalId, item, newest, names }: { workspaceId: string; conversationId: string; proposalId: string; item: StartedItem; newest?: ReadonlyMap<string, string>; names: readonly string[] }) {
  const { t } = useT();
  const queryClient = useQueryClient();
  const [first] = item.targetIds;
  const [open, setOpen] = useState(first ?? "");
  useLedTo(item.targetIds, setOpen);
  /** The later card that has this work now; null: it is here. */
  const movedTo = (id: string) => {
    const at = newest?.get(id);
    return at !== undefined && at !== proposalId ? at : null;
  };
  const card = (id: string) => {
    const later = movedTo(id);
    if (later) return <Moved to={later} />;
    return (
      <WorkCard
        workspaceId={workspaceId}
        kind={CARDS[item.target]}
        id={id}
        // The API's proposal names the new run already: the chat is read again to say the same.
        onReplaced={() => void queryClient.invalidateQueries({ queryKey: conversationQuery(workspaceId, conversationId).queryKey })}
      />
    );
  };
  if (item.targetIds.length === 1) return card(first!);
  return (
    <Accordion type="single" collapsible value={open} onValueChange={setOpen} className="rounded-xl border border-border">
      {item.targetIds.map((id, index) => (
        // Marked as its card is, for a link that leads to one whose row is closed. Not when the work is in a later card: a link leads there.
        <AccordionItem key={id} value={id} data-review={movedTo(id) ? undefined : id} tabIndex={-1} className="px-3 outline-none">
          <AccordionTrigger className="py-3">
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <Badge variant="off">{index + 1}</Badge>
              <span dir="auto" className="line-clamp-2 min-w-0 flex-1">
                {names[index] || t("chat.proposal.product")}
              </span>
            </span>
          </AccordionTrigger>
          <AccordionContent className="pb-3">{card(id)}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

/** In place of work that a later card changed: that this one is outdated, and the way there. */
function Moved({ to }: { to: string }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
      <Badge variant="off">{t("chat.proposal.outdated")}</Badge>
      <p className="min-w-0 flex-1 basis-48">{t("chat.proposal.moved")}</p>
      <ShowNewer cardId={to} />
    </div>
  );
}
