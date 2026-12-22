/**
 * What kind of work an AI call was, from its action's name (docs/features/team-roles.md, The
 * registry): the one place that maps an action to a kind, for the numbers by role. Pure. An action
 * of the team that is not named here is a task's: a new step of a task needs nothing added.
 */
import { CHAT_ACTIONS } from "@/modules/core/ai/ai.module";
import { PLAN_ACTION } from "./plan-rules";

/** In the order they are shown. */
export const WORK_KINDS = ["chat", "plan", "talk", "task", "site", "catalog"] as const;
export type WorkKind = (typeof WORK_KINDS)[number];

/** The actions that are not a task's, by their kind. */
/** A talk with one role alone (removed 2026-12-21, plan 15): its calls are still counted. */
export const TALK_ACTION = "team.talk";

const NAMED = new Map<string, WorkKind>([...CHAT_ACTIONS.map((action): [string, WorkKind] => [action, "chat"]), [PLAN_ACTION, "plan"], [TALK_ACTION, "talk"]]);

/** Null: not the team's work (for example preparing the brief). */
export function workKindOf(action: string): WorkKind | null {
  // `store.`: preparing a product for the store (commerce/store-manager.md), the Store manager's.
  // `site.`: drafting a store's site (sites/fill.md), the Web designer's draft and the Designer's pictures for it.
  return NAMED.get(action) ?? (action.startsWith("team.") ? "task" : action.startsWith("site.") ? "site" : action.startsWith("store.") ? "catalog" : null);
}
