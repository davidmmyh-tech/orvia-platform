/**
 * The rules of running a task (docs/features/plan-and-tasks.md): what a role is asked, which
 * refusals only pause a task, and when a working task counts as stuck. Pure, so each rule is
 * tested alone.
 */
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { type RoleId, ROLES } from "./roles";

/** The actions' names in the ledger and the AI call records: a role's writing, and the Designer's picture. */
export const TASK_ACTION = "team.task";
export const DESIGN_ACTION = "team.design";

/** A task working longer than this is stuck: its worker died or lost it. Staff retry or cancel it. */
export const TASK_STUCK_MINUTES = 30;
/** A paused task is tried again by itself after this long. */
export const TASK_PAUSE_MINUTES = 10;
/** The longest note a person writes when asking for changes to a draft. */
export const CHANGE_NOTE_MAX = 1000;

/**
 * Refusals that are not the task's fault and can end by themselves or by the person's doing
 * (credits, a plan, the brief, a switch): the task stays queued with the reason, and is tried again.
 */
export const PAUSE_CODES = ["credits_exhausted", "plan_required", "ai_unavailable", "ai_media_closed", "brief_incomplete"] as const;
/** Why a task failed: the product's photo is gone, or the model gave nothing usable. */
export const FAIL_CODES = ["photo_missing", "photo_mismatch", "failed"] as const;
export const TASK_ERRORS = [...PAUSE_CODES, ...FAIL_CODES] as const;
export type TaskError = (typeof TASK_ERRORS)[number];

export const isPauseCode = (code: string): code is (typeof PAUSE_CODES)[number] => (PAUSE_CODES as readonly string[]).includes(code);

/** The system turn of a task: the role's instructions, then the brief. Fixed per workspace and role, so the provider's cache can hit. */
export const taskSystemTurn = (role: RoleId, brief: string): TextTurn => ({ role: "system", content: `${ROLES[role].instructions}\n\n${brief}` });

/**
 * Said to whoever makes a picture for a business whose store has a template (the Designer, the
 * Product designer): the template's look, in its own words (`look` in @orvistra/templates), and
 * how far it goes. One text, for a task and for a store's own pictures.
 */
export const lookNote = (look: string): string =>
  `[The store's look]\n${look}\nThe business's online store is drawn in this look, so a picture made for the business fits it: where the task leaves the setting, the light, the mood or the composition open, choose them from this look. What the task and the person ask for comes first, and the brand's own colours and style in the brief still lead. A product in a photo is never changed to fit.`;

/** What a role works from: the campaign (none for work asked directly), the task, its products and, when it waited for one, that task's approved draft (for the Designer after the Social manager, its posts, numbered); for the Product designer, that the product's photo is the one to show; and, when changes were asked for, its last draft and the note. */
export function taskRequest(input: { goal: string | null; summary: string; what: string; products: readonly string[]; startFrom: string | null; posts?: string | null; photo?: boolean | "none"; look?: string | null; redo?: { draft: string; note: string; picture?: number | null } | null }): TextTurn {
  const parts = input.goal === null ? [] : [`[Campaign goal]\n${input.goal}`];
  if (input.photo === "none") parts.push("[The product]\nNo photo of the product was given. A picture of it is drawn first from your Product block, and every shot is drawn from that picture.");
  else if (input.photo) parts.push("[The product]\nThe product is the one in the photo, or with several photos, what they show. The image model is given the same photos: every shot shows only this, unchanged.");
  if (input.summary) parts.push(`[Summary of the conversation so far]\n${input.summary}`);
  if (input.products.length > 0) parts.push(`[Products this task is about]\n${input.products.join("\n")}`);
  // The Designer after the Social manager: the posts, numbered, in place of the draft they came from.
  if (input.posts) parts.push(`[Posts to make pictures for]\n${input.posts}`);
  else if (input.startFrom) parts.push(`[Approved draft to start from]\n${input.startFrom}`);
  // For a role that makes pictures: what the store they may be shown in looks like.
  if (input.look) parts.push(lookNote(input.look));
  parts.push(`[Your task]\n${input.what}`);
  // A person read the draft and asked for changes: the role writes it again, whole.
  // For one picture of a set: only that picture, the others are kept as they are.
  if (input.redo?.picture) parts.push(`[Picture ${String(input.redo.picture)} of your set, as you described it]\n${input.redo.draft}`, `[Changes asked for on this one picture: write this picture again with them, as one block, and no other picture]\n${input.redo.note}`);
  else if (input.redo) parts.push(`[Your last draft]\n${input.redo.draft}`, `[Changes asked for: write the whole draft again with them]\n${input.redo.note}`);
  return { role: "user", content: parts.join("\n\n") };
}

/** Whether a task that started working at `startedAt` is stuck at `now`. */
export const isStuck = (status: string, startedAt: Date | null, now: Date): boolean => status === "working" && startedAt !== null && now.getTime() - startedAt.getTime() > TASK_STUCK_MINUTES * 60_000;
