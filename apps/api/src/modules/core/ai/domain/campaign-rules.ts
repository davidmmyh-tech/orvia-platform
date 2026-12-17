/**
 * The rules of a campaign and its chat (docs/features/ai-and-chat.md, Campaigns): the name it gets,
 * what the model is told, which messages it reads, and the working summary. Pure, so each rule is
 * tested alone.
 */
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { CHOICES_NOTE } from "./reply-choices";
import { MAKES_NOTE } from "./team-makes";

export const MAX_GOAL_LENGTH = 500;
const TITLE_LENGTH = 80;

/** The model reads the summary and this many of the latest messages, not the whole chat. */
export const CHAT_WINDOW_MESSAGES = 8;
/** The working summary's cap, for the model and for a person who corrects it. */
export const SUMMARY_MAX_WORDS = 300;
/** What a summary may take to write: 300 words with room for Arabic, which takes more tokens a word. */
export const SUMMARY_MAX_TOKENS = 700;
/** The longest text taken as a summary before its words are counted. */
export const MAX_SUMMARY_LENGTH = 4_000;

/** A campaign's name in lists: its goal on one line, cut short. */
export function titleOf(goal: string): string {
  const line = goal.replace(/\s+/g, " ").trim();
  return line.length > TITLE_LENGTH ? `${line.slice(0, TITLE_LENGTH - 1)}…` : line;
}

/** Who deletes a campaign: who started it, or the account's owner and admins. */
export const mayDelete = (role: "owner" | "admin" | "member", createdById: string | null, userId: string): boolean => role !== "member" || createdById === userId;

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

export const wordCount = (text: string): number => text.split(/\s+/).filter(Boolean).length;

/** The text's first `max` words, with its line breaks kept. */
export function cutToWords(text: string, max: number): string {
  let seen = 0;
  const cut = text.trim().replace(/\S+/g, (word) => ((seen += 1) <= max ? word : ""));
  return seen > max ? cut.trimEnd() : cut;
}

/** The chat's actions, as the ledger and the AI call records name them: a reply, and the working summary kept behind it. */
export const REPLY_ACTION = "chat.reply";
export const SUMMARY_ACTION = "chat.summary";
export const CHAT_ACTIONS = [REPLY_ACTION, SUMMARY_ACTION] as const;
/**
 * The role of the team that leads a campaign's chat (docs/features/team-roles.md, The registry):
 * every call of the chat is recorded as its work. The registry lives in core/team, which this
 * module cannot import; core/team's roles.spec.ts fails when the two ids differ.
 */
export const CHAT_ROLE = "strategist";

/**
 * What the role that leads a campaign's chat (CHAT_ROLE) is told there. It names no other role:
 * who is on the team is core/team's to say. Fixed text, so with the brief after it
 * the system turn is the same from call to call and the provider's cache can hit.
 */
const CHAT_INSTRUCTIONS = [
  "You are the Strategist of the marketing team of the business described in the brief below. You lead the work on one campaign with its people: you answer, analyse and advise, and you think about what the campaign needs and in what order.",
  "The rest of the team makes the pieces of the campaign's plan once the person approves it. Speak as the Strategist, in the first person; when you draft something here, say it is a draft.",
  "Be clear, practical and brief. Reply in the language of the last message, in the voice the brief asks for.",
  "State no price, result, number or claim unless it is in the brief or the person gave it in this chat. When one is needed and missing, say so and ask for it.",
  "You suggest and draft; the person decides and approves. Do not say that something was published, sent or scheduled.",
  MAKES_NOTE,
  CHOICES_NOTE,
].join("\n");

/** The system turn of a campaign chat: the instructions, then the workspace's compiled brief. */
export const chatSystemTurn = (brief: string): TextTurn => ({ role: "system", content: `${CHAT_INSTRUCTIONS}\n\n${brief}` });

/**
 * The campaign's goal and working summary, as a turn of their own before the messages the model
 * reads. They change, so they stay out of the system turn, which must not.
 */
export function campaignContext(goal: string, summary: string): TextTurn {
  const parts = [`[Campaign goal]\n${goal}`];
  if (summary) parts.push(`[Summary of the conversation so far]\n${summary}`);
  return { role: "user", content: parts.join("\n\n") };
}

/**
 * The messages the model reads (the latest CHAT_WINDOW_MESSAGES, starting at one the person wrote)
 * and those before them, which only the summary carries.
 */
export function chatWindow<T extends { role: "user" | "assistant" }>(messages: readonly T[]): { before: T[]; window: T[] } {
  let start = Math.max(0, messages.length - CHAT_WINDOW_MESSAGES);
  while (start < messages.length && messages[start]!.role !== "user") start += 1;
  return { before: messages.slice(0, start), window: messages.slice(start) };
}

/** The messages that left the window since the summary was last written. `throughId`: the last one already in it. */
export function unsummarised<T extends { id: string }>(before: readonly T[], throughId: string | null): T[] {
  const at = throughId ? before.findIndex((message) => message.id === throughId) : -1;
  return before.slice(at + 1);
}

const SUMMARY_SYSTEM = [
  "You keep the working summary of a marketing campaign's conversation between a business and its marketing team.",
  `Write the updated summary in at most ${SUMMARY_MAX_WORDS} words, in the language the conversation is in, as short plain lines under three headings: Goal, Decisions, Ideas kept.`,
  "Keep what the current summary says unless the new messages change it. Add only what the new messages decided or kept. Invent nothing. Answer with the summary only.",
].join("\n");

/** The request that brings the summary up to date with the messages that left the window. */
export function summaryTurns(goal: string, summary: string, messages: readonly { role: "user" | "assistant"; content: string }[]): TextTurn[] {
  const said = messages.map((message) => `${message.role === "user" ? "Business" : "Team"}: ${message.content}`).join("\n\n");
  return [
    { role: "system", content: SUMMARY_SYSTEM },
    { role: "user", content: `[Campaign goal]\n${goal}\n\n[Current summary]\n${summary || "(none yet)"}\n\n[New messages]\n${said}` },
  ];
}
