/**
 * The rules of talking to one role (docs/features/team-roles.md, Talking to a role): what the
 * role is told, what it reads of the conversation, and the limits. Pure, so each is tested alone.
 */
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { can, ROLE_IDS, type RoleId } from "./roles";

/** How a role asks when it needs a choice: the same words as the campaign chat (core/ai reply-choices). Passed in, so these rules stay pure. */
export type ChoicesNote = string;

/** The action's name in the ledger and the AI call records. */
export const TALK_ACTION = "team.talk";
/** An answer writes at most this many tokens. */
export const TALK_MAX_TOKENS = 1_024;
/** The longest message a person may send, in characters. */
export const TALK_MESSAGE_MAX = 2_000;
/** The role reads this many of the latest messages before the new one. */
export const TALK_WINDOW = 10;
/** The most messages of a conversation the page is given: the latest. */
export const TALK_SHOWN = 100;

/** The subject of a conversation that is about no campaign. */
export const GENERAL = "general";
/** What names a role's conversation in a workspace: `general`, or the campaign it is about. */
export const scopeOf = (campaignId: string | null): string => campaignId ?? GENERAL;

/** Each role's name and craft, as the model is told them. The apps hold their own names for people. */
const SPECIALTY: Record<RoleId, { title: string; craft: string }> = {
  lead: { title: "Team lead", craft: "leading the team: what to make for a goal, who makes it and in what order; campaign goals, audiences, offers, channels and timing" },
  copywriter: { title: "Copywriter", craft: "long copy: landing pages, product descriptions, emails and ads, and the tone and structure that make them work" },
  social: { title: "Social manager", craft: "social media: posts, captions, calls to action, formats, and when to post on the channels in the brief" },
  designer: { title: "Designer", craft: "visual design: the pictures a campaign needs, their layout, the brand's colours and the text on them" },
  product: { title: "Product designer", craft: "product pictures: shots of a product in a setting, made from a photo of it, and a 3D model of it; which photo works best, and which settings, angles and light sell the product. It is asked from its own window in the team room, never through a campaign's plan" },
  store: { title: "Store manager", craft: "the store's products: a product's name, description, details, options and what it still needs before it can be sold. It prepares a product when asked from the products pages, never through a campaign's plan, and it never sets a price or a stock number the person did not give" },
  web: { title: "Web designer", craft: "the business's online store: what each page says, which sections it shows and how they are laid out. It drafts the site when asked from the site's editor, never through a campaign's plan" },
};

/**
 * The system turn of a conversation with a role: who it is and how it answers, then the brief.
 * Fixed per workspace and role, so the provider's cache can hit.
 */
export function talkSystemTurn(role: RoleId, brief: string, choicesNote: ChoicesNote): TextTurn {
  const me = SPECIALTY[role];
  const others = ROLE_IDS.filter((id) => id !== role).map((id) => `the ${SPECIALTY[id].title} (${SPECIALTY[id].craft})`);
  const said = [
    `You are the ${me.title} of this business's marketing team, talking with a person from the business. Your specialty is ${me.craft}.`,
    "Answer as that specialist: give clear advice, options and short examples from your own craft, and say what you can make for them and what you would need to know first.",
    `The rest of the team: ${others.join("; ")}. When the person asks for work one of them does, say which role does it and what you would add from your side; do not do that role's work.`,
    // The role that leads the campaign chats is here about no campaign: work on one belongs in that campaign's own chat.
    ...(can(role, "lead_chat") ? ["You also lead each campaign's own chat and write its plan there. This conversation is about no campaign in particular: for work on one campaign, tell the person to open that campaign, where you already know its goal and what was said."] : []),
    "Keep answers short and direct.",
    "Work only from the brief below and what the person tells you. Write in the language the person writes in, in the voice the brief asks for.",
    "State no price, result, number or claim unless it is in the brief or the person said it. When one is needed and missing, leave a clear placeholder in [brackets].",
    "Never say that something was published, sent or scheduled. What you write here is advice and drafts: nothing is used until the person approves it.",
    choicesNote,
  ];
  return { role: "system", content: `${said.join("\n")}\n\n${brief}` };
}

/** The campaign a conversation is about, as a turn of its own: it changes, so it stays out of the system turn. */
export function aboutCampaign(goal: string, summary: string): TextTurn {
  const parts = [`[The campaign this conversation is about]\n${goal}`];
  if (summary) parts.push(`[Summary of the campaign's own conversation so far]\n${summary}`);
  return { role: "user", content: parts.join("\n\n") };
}

/** What the role reads before the new message: the latest messages, starting at one the person wrote. */
export function talkWindow<T extends { role: "user" | "assistant" }>(latestFirst: readonly T[]): T[] {
  const read = latestFirst.slice(0, TALK_WINDOW).reverse();
  while (read[0]?.role === "assistant") read.shift();
  return read;
}
