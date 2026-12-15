/** Log event names for hiring (backend-logging skill). Ids and the role only. */
export const TeamEvent = {
  roleHired: "team.role_hired",
  roleLetGo: "team.role_let_go",
} as const;

/** Log event names for a campaign's plan. Ids, counts and credits only: never the goal or a task's text. */
export const PlanEvent = {
  drafted: "plan.drafted",
  draftFailed: "plan.draft_failed",
  edited: "plan.edited",
  approved: "plan.approved",
} as const;
