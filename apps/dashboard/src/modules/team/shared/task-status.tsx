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

/** What a task's badge says: its status, or "Paused" for one that waits with a reason. */
export function useTaskStatus(): (task: Pick<TaskWork, "status"> & { error: string | null }) => { tone: Tone; text: string } {
  const { t } = useT();
  return (task) => (isPaused(task) ? { tone: "warn", text: t("team.task.status.paused") } : { tone: TASK_TONE[task.status], text: t(`team.task.status.${task.status}`) });
}

/**
 * A task's status as its badge, the same on a plan's row, the Tasks page, the Dashboard and the
 * draft's card (plan-and-tasks.md, Running the tasks): a paused task is said as paused, in the
 * tone of what needs attention, never as one more task in the queue.
 */
export function TaskStatusBadge({ task }: { task: Pick<TaskWork, "status"> & { error: string | null } }) {
  const { tone, text } = useTaskStatus()(task);
  return <Badge variant={tone}>{text}</Badge>;
}
