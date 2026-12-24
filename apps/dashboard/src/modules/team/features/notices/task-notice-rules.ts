/**
 * What to tell a person about the team's work as it moves (plan-and-tasks.md, Notices): work that
 * started, a draft ready for their review, one approved by itself, one that failed. Worked out by
 * comparing the workspace's tasks with how they stood the last time they were read. Pure.
 */
import type { TaskWork } from "../../shared/task.service";

export type NoticeKind = "started" | "ready" | "approved" | "failed";
export interface TaskNotice {
  kind: NoticeKind;
  /** The tasks it is about: several of one kind are told as one notice. */
  tasks: TaskWork[];
}

/** How the tasks stood when they were last read, by id. */
export type Seen = ReadonlyMap<string, TaskWork["status"]>;
export const seenOf = (tasks: readonly TaskWork[]): Seen => new Map(tasks.map((task) => [task.taskId, task.status]));

/** In the order they are told: what needs the person first. */
const ORDER: readonly NoticeKind[] = ["failed", "ready", "approved", "started"];
const STARTED: ReadonlyArray<TaskWork["status"]> = ["queued", "working", "waiting"];

function kindOf(before: TaskWork["status"] | undefined, task: TaskWork): NoticeKind | null {
  if (before === task.status) return null;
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

/** Where a notice's work is looked at: the product studio for one 3D model, the Tasks page's group otherwise. */
export function noticeTarget(notice: TaskNotice): { to: "/w/$workspaceId/team/product" } | { to: "/w/$workspaceId/team/tasks"; group: "needs_you" | "working" | "done" } {
  if (notice.tasks.length === 1 && notice.tasks[0]!.make === "model3d") return { to: "/w/$workspaceId/team/product" };
  return { to: "/w/$workspaceId/team/tasks", group: notice.kind === "started" ? "working" : notice.kind === "approved" ? "done" : "needs_you" };
}
