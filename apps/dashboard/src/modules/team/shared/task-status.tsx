import { Badge } from "@orvistra/ui/ui/badge";
import { useT } from "@/lib/i18n";
import { isPaused } from "./task-rules";
import type { TaskWork } from "./task.service";

type Tone = "info" | "ok" | "warn" | "bad" | "off";

/** One tone per meaning (design skill, Status tones): the same wherever a task's status shows. */
export const TASK_TONE: Record<TaskWork["status"], Tone> = {
  queued: "info",
  waiting: "off",
  working: "info",
  in_review: "warn",
  approved: "ok",
  changes_requested: "info",
  failed: "bad",
  cancelled: "off",
};

/** What a badge needs of a task. `replacedById`: the task that took its place, where the caller knows it. */
type Told = Pick<TaskWork, "status"> & { error: string | null; replacedById?: string | null };

/** What a task's badge says: its status, "Paused" for one that waits with a reason, or "Outdated" for one another task took the place of: nobody discarded it. */
export function useTaskStatus(): (task: Told) => { tone: Tone; text: string } {
  const { t } = useT();
  return (task) => {
    if (isPaused(task)) return { tone: "warn", text: t("team.task.status.paused") };
    if (task.status === "cancelled" && task.replacedById) return { tone: "off", text: t("team.task.status.outdated") };
    return { tone: TASK_TONE[task.status], text: t(`team.task.status.${task.status}`) };
  };
}

/**
 * A task's status as its badge, the same on a plan's row, the Tasks page, the Dashboard and the
 * draft's card (plan-and-tasks.md, Running the tasks): a paused task is said as paused, in the
 * tone of what needs attention, never as one more task in the queue.
 */
export function TaskStatusBadge({ task }: { task: Told }) {
  const { tone, text } = useTaskStatus()(task);
  return <Badge variant={tone}>{text}</Badge>;
}
