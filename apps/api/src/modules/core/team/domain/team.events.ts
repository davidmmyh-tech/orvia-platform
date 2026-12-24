/** Log event names for a campaign's plan. Ids, counts and credits only: never the goal or a task's text. */
export const PlanEvent = {
  drafted: "plan.drafted",
  draftFailed: "plan.draft_failed",
  edited: "plan.edited",
  approved: "plan.approved",
} as const;

/** Log event names for running tasks. Ids, the role, credits and error keys only: never a task's or a draft's text. */
export const RoleChatEvent = {
  answered: "role_chat.answered",
  failed: "role_chat.failed",
} as const;

export const PostEvent = {
  stored: "posts.stored",
  saved: "post.saved",
  removed: "post.removed",
  pictureNotKept: "post.picture_not_kept",
} as const;

export const TaskEvent = {
  started: "task.started",
  paused: "task.paused",
  failed: "task.failed",
  lost: "task.lost",
  recovered: "task.recovered",
  gaveUp: "task.gave_up",
  logoNotPlaced: "task.logo_not_placed",
  retried: "task.retried",
  cancelled: "task.cancelled",
  asked: "task.asked",
  discarded: "task.discarded",
  fullAsked: "task.full_asked",
  approved: "task.approved",
  setCutShort: "task.set_cut_short",
  changesAsked: "task.changes_asked",
  draftMade: "draft.made",
  runFailed: "task.run_failed",
} as const;
