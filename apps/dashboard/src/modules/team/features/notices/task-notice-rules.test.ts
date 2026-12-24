import { describe, expect, it } from "vitest";
import type { TaskWork } from "../../shared/task.service";
import { noticeTarget, seenOf, taskNotices } from "./task-notice-rules";

const task = (taskId: string, status: TaskWork["status"], extra: Partial<TaskWork> = {}) => ({ taskId, status, role: "designer", make: null, approvedAutomatically: false, what: `Work ${taskId}`, ...extra }) as TaskWork;
const kinds = (before: TaskWork[] | null, now: TaskWork[]) => taskNotices(before && seenOf(before), now).map((notice) => [notice.kind, notice.tasks.map((each) => each.taskId)]);

describe("notices about the team's work", () => {
  it("says nothing the first time the tasks are read, and nothing when none moved", () => {
    expect(kinds(null, [task("a", "in_review"), task("b", "queued")])).toEqual([]);
    expect(kinds([task("a", "working")], [task("a", "working")])).toEqual([]);
  });

  it("tells work that started, a draft ready, one approved by itself and one that failed; several of a kind as one", () => {
    const before = [task("a", "working"), task("b", "working"), task("c", "working"), task("d", "queued")];
    const now = [task("a", "in_review"), task("b", "approved", { approvedAutomatically: true }), task("c", "failed"), task("d", "in_review"), task("e", "queued"), task("f", "waiting")];
    expect(kinds(before, now)).toEqual([["failed", ["c"]], ["ready", ["a", "d"]], ["approved", ["b"]], ["started", ["e", "f"]]]);
  });

  it("leaves out what the person did themselves, and an older task that only came back into the list", () => {
    // Approved or sent back by a person; a preview approved into the full model.
    expect(kinds([task("a", "in_review"), task("b", "in_review"), task("c", "in_review")], [task("a", "approved"), task("b", "changes_requested"), task("c", "queued")])).toEqual([]);
    expect(kinds([], [task("old", "approved", { approvedAutomatically: true }), task("gone", "failed")])).toEqual([]);
    // Made between two reads: it is ready, and that is news.
    expect(kinds([], [task("quick", "in_review")])).toEqual([["ready", ["quick"]]]);
    // Run again after it failed, then failing again, is told again.
    expect(kinds([task("a", "queued")], [task("a", "failed")])).toEqual([["failed", ["a"]]]);
  });

  it("leads to where the work is: the Tasks page's group, or the product studio for one 3D model", () => {
    const of = (kind: "started" | "ready" | "approved" | "failed", ...tasks: TaskWork[]) => noticeTarget({ kind, tasks });
    expect(of("started", task("a", "queued"))).toEqual({ to: "/w/$workspaceId/team/tasks", group: "working" });
    expect(of("ready", task("a", "in_review"))).toEqual({ to: "/w/$workspaceId/team/tasks", group: "needs_you" });
    expect(of("failed", task("a", "failed"))).toEqual({ to: "/w/$workspaceId/team/tasks", group: "needs_you" });
    expect(of("approved", task("a", "approved"))).toEqual({ to: "/w/$workspaceId/team/tasks", group: "done" });
    const model = task("m", "in_review", { make: "model3d", role: "product" });
    expect(of("ready", model)).toEqual({ to: "/w/$workspaceId/team/product" });
    expect(of("ready", model, task("a", "in_review"))).toEqual({ to: "/w/$workspaceId/team/tasks", group: "needs_you" });
  });
});
