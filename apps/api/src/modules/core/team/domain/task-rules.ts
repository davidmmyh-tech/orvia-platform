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
/** Why a task failed: its role was let go, or the model gave nothing usable. */
export const FAIL_CODES = ["role_not_hired", "failed"] as const;
export const TASK_ERRORS = [...PAUSE_CODES, ...FAIL_CODES] as const;
export type TaskError = (typeof TASK_ERRORS)[number];

export const isPauseCode = (code: string): code is (typeof PAUSE_CODES)[number] => (PAUSE_CODES as readonly string[]).includes(code);

/** The system turn of a task: the role's instructions, then the brief. Fixed per workspace and role, so the provider's cache can hit. */
export const taskSystemTurn = (role: RoleId, brief: string): TextTurn => ({ role: "system", content: `${ROLES[role].instructions}\n\n${brief}` });

/** What a role works from: the campaign, the task, its products and, when it waited for one, that task's approved draft (for the Designer after the Social manager, its posts, numbered); and, when changes were asked for, its last draft and the note. */
export function taskRequest(input: { goal: string; summary: string; what: string; products: readonly string[]; startFrom: string | null; posts?: string | null; redo?: { draft: string; note: string } | null }): TextTurn {
  const parts = [`[Campaign goal]\n${input.goal}`];
  if (input.summary) parts.push(`[Summary of the conversation so far]\n${input.summary}`);
  if (input.products.length > 0) parts.push(`[Products this task is about]\n${input.products.join("\n")}`);
  // The Designer after the Social manager: the posts, numbered, in place of the draft they came from.
  if (input.posts) parts.push(`[Posts to make pictures for]\n${input.posts}`);
  else if (input.startFrom) parts.push(`[Approved draft to start from]\n${input.startFrom}`);
  parts.push(`[Your task]\n${input.what}`);
  // A person read the draft and asked for changes: the role writes it again, whole.
  if (input.redo) parts.push(`[Your last draft]\n${input.redo.draft}`, `[Changes asked for: write the whole draft again with them]\n${input.redo.note}`);
  return { role: "user", content: parts.join("\n\n") };
}

/** Whether a task that started working at `startedAt` is stuck at `now`. */
export const isStuck = (status: string, startedAt: Date | null, now: Date): boolean => status === "working" && startedAt !== null && now.getTime() - startedAt.getTime() > TASK_STUCK_MINUTES * 60_000;
