/**
 * What to tell a person about the team's work as it moves (plan-and-tasks.md, Notices): work that
 * started, a draft ready for their review, one approved by itself, one that failed, one that is
 * paused. Worked out by comparing the workspace's tasks with how they stood the last time they
 * were read. Pure.
 */
import { isPaused, studioOf } from "../../shared/task-rules";
import type { TaskWork } from "../../shared/task.service";

export type NoticeKind = "started" | "ready" | "approved" | "failed" | "paused";
export interface TaskNotice {
  kind: NoticeKind;
  /** The tasks it is about: several of one kind are told as one notice. */
  tasks: TaskWork[];
}

/** How a task stood when it was last read: its status, and the pause it was last told for (kept while it is still queued or working, so the same pause met again at each try is told once). */
interface SeenTask {
  status: TaskWork["status"];
  pause: TaskWork["error"];
}
/** How the tasks stood when they were last read, by id. */
export type Seen = ReadonlyMap<string, SeenTask>;
export const seenOf = (tasks: readonly TaskWork[], before: Seen | null = null): Seen =>
  new Map(tasks.map((task) => [task.taskId, { status: task.status, pause: isPaused(task) ? task.error : task.status === "queued" || task.status === "working" ? (before?.get(task.taskId)?.pause ?? null) : null }]));

/** In the order they are told: what needs the person first. */
const ORDER: readonly NoticeKind[] = ["failed", "paused", "ready", "approved", "started"];
const STARTED: ReadonlyArray<TaskWork["status"]> = ["queued", "working", "waiting"];

function kindOf(before: SeenTask | undefined, task: TaskWork): NoticeKind | null {
  // Paused with a reason not told yet: new work that could not start, or work that stopped. Tried again and paused for the same reason is not news.
  if (isPaused(task)) return before?.pause === task.error ? null : "paused";
  if (before?.status === task.status) return null;
  if (task.status === "in_review") return "ready";
  // Not seen before: only what is new for sure. An older task can come back into a list that shows the latest ones.
  if (before === undefined) return STARTED.includes(task.status) ? "started" : null;
  if (task.status === "failed") return "failed";
  // Approved by a person is their own doing, and needs no telling.
  if (task.status === "approved" && task.approvedAutomatically) return "approved";
  return null;
}

/**
 * The notices for the tasks as they are `now`, given how they stood `before`. Nothing the first
 * time they are read (`before` null): what was already there is not news.
 */
export function taskNotices(before: Seen | null, now: readonly TaskWork[]): TaskNotice[] {
  if (!before) return [];
  const byKind = new Map<NoticeKind, TaskWork[]>();
  for (const task of now) {
    const kind = kindOf(before.get(task.taskId), task);
    if (kind) byKind.set(kind, [...(byKind.get(kind) ?? []), task]);
  }
  return ORDER.flatMap((kind) => (byKind.has(kind) ? [{ kind, tasks: byKind.get(kind)! }] : []));
}

/**
 * Where a notice's work is looked at: its role's studio for one 3D model or one video asked for
 * directly, the Tasks page otherwise, on the group it is in (a campaign's video is a task of its
 * plan). Paused work is in one group or another by its reason, which is the API's to say, so it
 * opens the whole list: what needs the person comes first there.
 */
export function noticeTarget(notice: TaskNotice): { to: "/w/$workspaceId/team/product" | "/w/$workspaceId/team/video" } | { to: "/w/$workspaceId/team/tasks"; group?: "needs_you" | "working" | "done" } {
  const [only] = notice.tasks;
  const studio = notice.tasks.length === 1 && only ? studioOf(only) : null;
  if (studio) return { to: studio };
  if (notice.kind === "paused") return { to: "/w/$workspaceId/team/tasks" };
  return { to: "/w/$workspaceId/team/tasks", group: notice.kind === "started" ? "working" : notice.kind === "approved" ? "done" : "needs_you" };
}
