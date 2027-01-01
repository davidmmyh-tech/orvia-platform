/** Log event names for a campaign's plan. Ids, counts and credits only: never the goal or a task's text. */
export const PlanEvent = {
  drafted: "plan.drafted",
  draftFailed: "plan.draft_failed",
  /** Part of what the Team chat wrote could not be read: where and why, never what was written. */
  partUnread: "plan.part_unread",
  edited: "plan.edited",
  approved: "plan.approved",
  changed: "plan.changed",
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
  /** A campaign's video was put on posts stored before it was approved. */
  videoAttached: "posts.video_attached",
  pictureAttached: "posts.picture_attached",
} as const;

export const TaskEvent = {
  started: "task.started",
  paused: "task.paused",
  failed: "task.failed",
  lost: "task.lost",
  recovered: "task.recovered",
  gaveUp: "task.gave_up",
  logoNotPlaced: "task.logo_not_placed",
  /** What was chosen to go on a picture or a video's end card could not be drawn: the piece is kept without it, and its draft says so. */
  marksNotPlaced: "task.marks_not_placed",
  retried: "task.retried",
  cancelled: "task.cancelled",
  asked: "task.asked",
  discarded: "task.discarded",
  /** Work asked for in a chat whose change was confirmed: another took its place. */
  replaced: "task.replaced",
  fullAsked: "task.full_asked",
  approved: "task.approved",
  setCutShort: "task.set_cut_short",
  /** A draft held fewer posts than were decided, and was asked for again once. */
  postsMissing: "task.posts_missing",
  changesAsked: "task.changes_asked",
  draftMade: "draft.made",
  runFailed: "task.run_failed",
} as const;

/** Log event names for a workspace's own skills. Ids, roles and the switch only: never a skill's name or words. */
export const SkillEvent = {
  added: "skill.added",
  changed: "skill.changed",
  removed: "skill.removed",
} as const;
