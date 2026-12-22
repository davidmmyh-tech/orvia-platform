/**
 * The rules of a campaign's plan (docs/features/plan-and-tasks.md): what the Team lead is asked,
 * how its answer is checked, how a person edits the lines, and what state a line's task starts in.
 * Pure, so each rule is tested alone.
 */
import { z } from "zod";
import type { TextTurn } from "@/infra/providers/ai/text-model.port";
import { firstJsonObject } from "@/modules/core/brief/brief.module";
import { PICTURES_PLAN_NOTE } from "./design-rules";
import { CHAT_LEAD, type RoleId, ROLES, rolesWith } from "./roles";

/** The most tasks a plan holds. */
export const PLAN_MAX_TASKS = 10;
/** The most characters of a task's "what to make". */
export const TASK_WHAT_MAX = 300;

/** A line of a plan that is still a draft. Approving the plan makes a task of it, with the same id. */
export interface PlanLine {
  id: string;
  role: RoleId;
  what: string;
  /** Brief products it is about. */
  productIds: string[];
  /** The line whose approved draft this one starts from. */
  waitsForId: string | null;
}

/** The roles a plan gives work to: every role but the Team lead, who only plans, and a role that works only when asked directly. */
/** The action's name in the ledger, the AI call records and the admin's numbers. */
export const PLAN_ACTION = "team.plan";

export const PLAN_MAKERS: readonly RoleId[] = rolesWith("plan_tasks");

const PLAN_SHAPE = [
  "Answer with one JSON object and nothing else, in this shape:",
  `{"tasks": [{"role": a role from the list you are given, "what": what to make, in one or two sentences, "products": names of the products it is about, from the list you are given (may be empty), "waitsFor": the number of an earlier task whose approved result this one needs, or null}]}`,
  `At most ${PLAN_MAX_TASKS} tasks; fewer is better. Tasks are numbered from 1 in the order you give them. Give work only to the roles in the list. One task makes one thing.`,
  PICTURES_PLAN_NOTE,
  "When web is in the list, it makes one thing: a landing page on the business's own store, where the campaign's posts send people. At most one such task in a plan. When the list has no web, plan no page of the store.",
  `Write "what" in the language of the campaign's goal, in at most ${TASK_WHAT_MAX} characters.`,
].join("\n");

/** The system turn of a plan request: the Team lead's instructions, the shape, then the brief. Fixed per workspace, so the provider's cache can hit. */
export const planSystemTurn = (brief: string): TextTurn => ({ role: "system", content: `${ROLES[CHAT_LEAD].instructions}\n\n${PLAN_SHAPE}\n\n${brief}` });

/** What the Team lead plans from: the campaign, what was said lately, the roles it may use and the products. */
export function planRequest(input: { goal: string; summary: string; messages: readonly { role: "user" | "assistant"; content: string }[]; makers: readonly RoleId[]; products: readonly string[]; note?: string | null; before?: string | null }): TextTurn {
  const parts = [`[Campaign goal]\n${input.goal}`];
  if (input.summary) parts.push(`[Summary of the conversation so far]\n${input.summary}`);
  if (input.messages.length > 0) parts.push(`[Latest messages]\n${input.messages.map((message) => `${message.role === "user" ? "Business" : "Team"}: ${message.content}`).join("\n\n")}`);
  parts.push(`[Roles you may give work to]\n${input.makers.join(", ")}`);
  if (input.products.length > 0) parts.push(`[Products]\n${input.products.join("\n")}`);
  // Asked again with a note (plan 15): the plan as it is, and what to change in it.
  if (input.note) parts.push(`${input.before ? `[The plan as it is now]\n${input.before}\n\n` : ""}[What to change, from the person]\n${input.note}`);
  return { role: "user", content: parts.join("\n\n") };
}

/** Added to the request when the first answer was not a valid plan: asked once more, then given up. */
export const PLAN_RETRY_NOTE = "Your last answer was not a valid plan. Answer again with the JSON object only, in the shape asked, using only the roles and products listed.";

/**
 * The plan in a model's answer, or null when it is not one: no JSON, no task, more than
 * PLAN_MAX_TASKS, a role not offered, or a task waiting for one that is not before it.
 * A product name not in the brief is dropped: the task still stands.
 */
export function parsePlan(answer: string, makers: readonly RoleId[], products: readonly { id: string; name: string }[], newId: () => string): PlanLine[] | null {
  if (makers.length === 0) return null;
  const shape = z.object({
    tasks: z
      .array(
        z.object({
          role: z.enum(makers as [RoleId, ...RoleId[]]),
          what: z.string().trim().min(1).max(TASK_WHAT_MAX),
          products: z.array(z.string()).nullish(),
          waitsFor: z.number().int().min(1).nullish(),
        }),
      )
      .min(1)
      .max(PLAN_MAX_TASKS),
  });
  const parsed = shape.safeParse(firstJsonObject(answer));
  if (!parsed.success) return null;
  const { tasks } = parsed.data;
  if (tasks.some((task, index) => task.waitsFor != null && task.waitsFor > index)) return null;
  const byName = new Map(products.map((product) => [product.name.trim().toLowerCase(), product.id]));
  const ids = tasks.map(() => newId());
  return tasks.map((task, index) => ({
    id: ids[index]!,
    role: task.role,
    what: task.what.replace(/\s+/g, " "),
    productIds: [...new Set((task.products ?? []).map((name) => byName.get(name.trim().toLowerCase())).filter((id): id is string => id !== undefined))],
    waitsForId: task.waitsFor != null ? ids[task.waitsFor - 1]! : null,
  }));
}

/** The lines without one of them. A line that waited for it waits for nothing. */
export const withoutLine = (lines: readonly PlanLine[], id: string): PlanLine[] =>
  lines.filter((line) => line.id !== id).map((line) => (line.waitsForId === id ? { ...line, waitsForId: null } : line));

/** The lines with one line's "what to make" changed. */
export const withWhat = (lines: readonly PlanLine[], id: string, what: string): PlanLine[] => lines.map((line) => (line.id === id ? { ...line, what } : line));

/** The state a task starts in when its plan is approved: one that waits for another starts when that one's draft is approved. */
export const startingStatus = (line: Pick<PlanLine, "waitsForId">): "queued" | "waiting" => (line.waitsForId ? "waiting" : "queued");
