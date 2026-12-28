import { Button } from "@orvistra/ui/ui/button";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { ReviewHold } from "@/lib/review/review-place";
import type { ChatMessage } from "../../shared/chat.service";
import { useWaiting } from "../../shared/use-waiting";
import { campaignsOf, followUp } from "./follow-up-rules";
import { isUndecided } from "./thread-rules";

/**
 * What the chat says by itself about the work it started, with the next step (ai-and-chat.md, The
 * next step): drafts are ready, some of it stopped, or everything here was answered and what comes
 * after can be asked. Worked out from what waits, with no call to a model. Nothing otherwise, and
 * never that all is answered while a card still waits to be confirmed.
 */
export function FollowUp({ workspaceId, conversationId, campaignId, messages, holds, onShow, onNext }: { workspaceId: string; conversationId: string | null; campaignId: string | null; messages: readonly ChatMessage[]; /** The work a newer card is about: it is answered there first. */ holds?: ReadonlyMap<string, ReviewHold>; onShow: (work: string) => void; onNext: (words: string) => void }) {
  const { t, locale } = useT();
  const waiting = useWaiting(workspaceId);
  const { review, stopped, work, changing } = followUp(waiting.data ?? [], conversationId, campaignsOf(messages, campaignId), holds);
  const undecided = changing > 0 || messages.some((message) => message.proposals.some(isUndecided));
  // Something here waited while this chat was open: once nothing does, it was answered.
  const [had, setHad] = useState(false);
  if (work !== null && !had) setHad(true);
  if (!waiting.data || (work === null && (!had || undecided))) return null;
  const count = (n: number) => ({ count: new Intl.NumberFormat(locale).format(n) });
  const says = [
    ...(work === null ? [t("chat.next.answered")] : []),
    ...(review > 0 ? [review === 1 ? t("chat.next.ready.one") : t("chat.next.ready", count(review))] : []),
    ...(stopped > 0 ? [stopped === 1 ? t("chat.next.stopped.one") : t("chat.next.stopped", count(stopped))] : []),
  ];
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-subtle px-4 py-3">
      <p className="text-sm">{says.join(" ")}</p>
      {work === null ? (
        <Button size="sm" onClick={() => onNext(t("chat.next.words"))}>
          {t("chat.next.ask")}
        </Button>
      ) : (
        <Button size="sm" variant={review > 0 ? "default" : "outline"} onClick={() => onShow(work)}>
          {t(review > 0 ? "chat.next.review" : "chat.next.why")}
        </Button>
      )}
    </div>
  );
}
