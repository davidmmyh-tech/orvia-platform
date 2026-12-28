import type { ReviewHold } from "@/lib/review/review-place";
import type { ChatMessage, WaitingItem } from "../../shared/chat.service";

/** What a chat says about the work it started, once some of it is ready or stopped (ai-and-chat.md, The next step). Pure. */
export interface NextStep {
  /** How much is ready for an answer, and how much stopped. */
  review: number;
  stopped: number;
  /** The card to go to: the first that is ready, else the first that stopped. */
  work: string | null;
  /** How much waits, but not for an answer now: a card that waits for the person would take its place. */
  changing: number;
}

/** The campaigns this chat is about: its own, and those its proposals started. */
export function campaignsOf(messages: readonly Pick<ChatMessage, "proposals">[], own: string | null): Set<string> {
  const started = messages.flatMap((message) => message.proposals.flatMap((proposal) => proposal.items.flatMap((item) => (item.target === "campaign" ? item.targetIds : []))));
  return new Set([...(own ? [own] : []), ...started]);
}

/** Of what waits in the workspace, what this chat asked for. `holds`: the work a newer card is about (thread-rules.ts). */
export function followUp(items: readonly WaitingItem[], conversationId: string | null, campaigns: ReadonlySet<string>, holds: ReadonlyMap<string, ReviewHold> = new Map()): NextStep {
  // A campaign's page has no card in the chat: it is published on its own page, and found in "What's waiting for me".
  const asked = items.filter((item) => (item.kind === "page" && item.campaignId !== null ? false : (item.chatId !== null && item.chatId === conversationId) || (item.campaignId !== null && campaigns.has(item.campaignId))));
  const mine = asked.filter((item) => holds.get(item.id)?.why !== "changing");
  const ready = mine.filter((item) => item.state === "review");
  const first = ready[0] ?? mine[0];
  // A campaign's plan and tasks are all in the campaign's one card.
  return { review: ready.length, stopped: mine.length - ready.length, work: first ? (first.campaignId ?? first.id) : null, changing: asked.length - mine.length };
}
