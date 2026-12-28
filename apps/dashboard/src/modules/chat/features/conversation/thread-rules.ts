import type { ReviewHold } from "@/lib/review/review-place";
import type { ChatMessage, ChatProposal } from "../../shared/chat.service";

/**
 * What a chat shows, worked out from what was read of it and what this page is in the middle of
 * (ai-and-chat.md, A reply goes on and When a card is outdated): where a reply being written goes
 * among the messages, whether one was answered, which cards wait for a reply, and which work a
 * newer card is about. Pure.
 */

type Messages = readonly ChatMessage[];

/** The messages with one that was just saved among them, by its time, as the API orders them. One that is there already stays as it was read. */
export function withMessage(messages: Messages, saved: ChatMessage): ChatMessage[] {
  if (messages.some((message) => message.id === saved.id)) return [...messages];
  const at = messages.findIndex((message) => message.createdAt > saved.createdAt);
  return at === -1 ? [...messages, saved] : [...messages.slice(0, at), saved, ...messages.slice(at)];
}

/** Whether a reply came after this message. */
export function answeredAfter(messages: Messages, id: string): boolean {
  const at = messages.findIndex((message) => message.id === id);
  return at !== -1 && messages.slice(at + 1).some((message) => message.role === "assistant");
}

/** The messages on both sides of a reply being written for the message `after`: what is said meanwhile goes below it, where the API keeps it. With no such message, all of them are above. */
export function aroundReply(messages: Messages, after: string | null): { above: Messages; below: Messages } {
  const at = after === null ? -1 : messages.findIndex((message) => message.id === after);
  return at === -1 ? { above: messages, below: [] } : { above: messages.slice(0, at + 1), below: messages.slice(at + 1) };
}

/** How many messages come before the last thing a person said: all of them while something is on its way (`sending`). */
export function beforeLastSaid(messages: Messages, sending: boolean): number {
  return sending ? messages.length : Math.max(0, messages.map((message) => message.role).lastIndexOf("user"));
}

/** Whether a proposal still waits for an answer. */
export const isUndecided = (proposal: ChatProposal): boolean => proposal.standing !== "replaced" && (proposal.status === "open" || proposal.status === "failed" || proposal.status === "partial");

/** The cards from before the last thing a person said, by id: while it is being answered they are not decided, as the reply may change them. */
export function heldCards(messages: Messages, sending: boolean): ReadonlySet<string> {
  return new Set(messages.slice(0, beforeLastSaid(messages, sending)).flatMap((message) => message.proposals.filter(isUndecided).map((proposal) => proposal.id)));
}

const startedBy = (message: ChatMessage): string[] => message.proposals.flatMap((proposal) => proposal.items.flatMap((item) => item.targetIds));

/**
 * The work of this chat that is not answered now, by its id. While the last thing said is being
 * answered (`answering`), the drafts of the last work before it: the reply may change them. And
 * the work a card that still waits for the person would take the place of.
 */
export function holdsOf(messages: Messages, answering: boolean, sending: boolean): ReadonlyMap<string, ReviewHold> {
  const holds = new Map<string, ReviewHold>();
  if (answering) {
    const last = messages.slice(0, beforeLastSaid(messages, sending)).map(startedBy).filter((ids) => ids.length > 0).at(-1);
    for (const id of last ?? []) holds.set(id, { why: "answering" });
  }
  for (const proposal of messages.flatMap((message) => message.proposals).filter(isUndecided)) for (const id of proposal.items.flatMap((item) => item.replaces)) holds.set(id, { why: "changing", by: proposal.id });
  return holds;
}

/** The newest card each piece of work is in, by the work's id: work that was changed is in the card that asked for it and in the one that changed it, and is shown once, in the newest. */
export function newestCards(messages: Messages): ReadonlyMap<string, string> {
  return new Map(messages.flatMap((message) => message.proposals.flatMap((proposal) => proposal.items.flatMap((item) => item.targetIds.map((id) => [id, proposal.id] as const)))));
}
