/**
 * What waits for a person in a workspace (docs/features/ai-and-chat.md, What's waiting for me):
 * the shape of one waiting thing, whatever module made it, and how the Team chat is told of them.
 * Pure: no database and no clock.
 */

/** A task of the team, a campaign's plan, a product the Store manager drafted, changes the Web designer proposes for a public store, or a page the team wrote. */
export const WAITING_KINDS = ["task", "plan", "product_draft", "site_fill", "page"] as const;
export type WaitingKind = (typeof WAITING_KINDS)[number];

/** `review`: something is made and waits for an answer. `failed`: it was not made and can be asked for again. `paused`: it goes on once the person ends what stopped it (credits, a plan, the brief). */
export const WAITING_STATES = ["review", "failed", "paused"] as const;
export type WaitingState = (typeof WAITING_STATES)[number];

/** One thing that waits, as a reference: its card reads the thing itself from its own module, so nothing of it is copied here. */
export interface WaitingItem {
  kind: WaitingKind;
  /** The task's, the draft's, the proposal's or the page's id; for a plan, its campaign's. */
  id: string;
  state: WaitingState;
  /** The role of the team that made it. */
  role: string;
  /** What it is of, in the business's own words: what a task asked for, a product's name, a page's title. Empty when it has none. */
  title: string;
  campaignId: string | null;
  campaignTitle: string | null;
  /** The chat it was asked in, when that chat is still there. */
  chatId: string | null;
  /** Since when. */
  at: Date;
}

/** How the model is told a kind, in English like everything it is told: one, and more than one. */
const NAMES: Record<WaitingKind, [string, string]> = {
  task: ["draft of the team's work (posts, a picture, a video, a 3D model or a page's words)", "drafts of the team's work (posts, pictures, videos, 3D models or a page's words)"],
  plan: ["campaign plan", "campaign plans"],
  product_draft: ["drafted product", "drafted products"],
  site_fill: ["set of changes to the store's site", "sets of changes to the store's site"],
  page: ["store page to publish on its own page", "store pages to publish on their own pages"],
};

const order: Record<WaitingState, number> = { review: 0, failed: 1, paused: 2 };
/** What can be answered first, then what stopped; the latest of each first. */
export const inOrder = (items: readonly WaitingItem[]): WaitingItem[] => [...items].sort((a, b) => order[a.state] - order[b.state] || b.at.getTime() - a.at.getTime());

/**
 * Told to the Team chat with every reply: how many things wait, by kind, and nothing of what they
 * hold. It changes from one reply to the next, so it goes with today's date and never in the
 * system turn. At most a line per kind and one for what stopped: under 300 tokens.
 */
export function waitingNote(items: ReadonlyArray<Pick<WaitingItem, "kind" | "state">>): string {
  const lines = WAITING_KINDS.flatMap((kind) => {
    const count = items.filter((item) => item.kind === kind && item.state === "review").length;
    return count > 0 ? [`- ${String(count)} ${NAMES[kind][count === 1 ? 0 : 1]}`] : [];
  });
  const stopped = items.filter((item) => item.state !== "review").length;
  if (stopped > 0) lines.push(`- ${String(stopped)} that stopped (a failure, or no credits) and can be run again`);
  return `[Waiting for the person's answer now, in the whole workspace]\n${lines.length > 0 ? lines.join("\n") : "Nothing."}`;
}
