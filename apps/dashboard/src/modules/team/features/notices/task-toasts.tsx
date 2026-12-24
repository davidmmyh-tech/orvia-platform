import { toast } from "@orvistra/ui/ui/sonner";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";
import { shortTitle } from "@/lib/notices";
import { isMoving, taskListQuery, WORK_REFRESH_MS } from "../../shared/task-queries";
import type { TaskWork } from "../../shared/task.service";
import { noticeTarget, type Seen, seenOf, type TaskNotice, taskNotices } from "./task-notice-rules";

/** How often the tasks are read while nothing is being made: soon enough to hear of work a teammate or a plan started. */
const IDLE_REFRESH_MS = 30_000;

/**
 * Tells the person, on any page of the workspace, when the team's work moves (plan-and-tasks.md,
 * Notices): work started, a draft ready for their review, one approved by itself, one that failed,
 * each as a toast with the way to where it is. It reads the workspace's tasks, often while
 * something is being made and seldom otherwise, and draws nothing itself. Mounted once per
 * workspace by the shell, with `key` the workspace, so another workspace starts from its own tasks.
 */
export function TaskToasts({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const navigate = useNavigate();
  const tasks = useQuery({ ...taskListQuery(workspaceId, {}), refetchInterval: (query) => (query.state.data?.items.some((task) => isMoving(task.status)) ? WORK_REFRESH_MS : IDLE_REFRESH_MS) });
  const seen = useRef<Seen | null>(null);
  const items = tasks.data?.items;

  useEffect(() => {
    if (!items) return;
    const notices = taskNotices(seen.current, items);
    seen.current = seenOf(items);
    const titleOf = (task: TaskWork) => {
      const title = task.make ? t(`team.product.make.${task.make}`) : task.what;
      return `${t(`roles.${task.role}.name`)}: ${shortTitle(title)}`;
    };
    const tell = (notice: TaskNotice) => {
      const [first] = notice.tasks;
      const one = notice.tasks.length === 1 && first;
      const target = noticeTarget(notice);
      const open = () => void (target.to === "/w/$workspaceId/team/tasks" ? navigate({ to: target.to, params: { workspaceId }, search: { group: target.group } }) : navigate({ to: target.to, params: { workspaceId } }));
      const show = notice.kind === "failed" ? toast.error : toast;
      show(one ? t(`team.notice.${notice.kind}`) : t(`team.notice.${notice.kind}.many`, { count: String(notice.tasks.length) }), {
        // One toast per task and state: read twice, it is told once.
        id: `${notice.kind}:${notice.tasks.map((task) => task.taskId).join(",")}`,
        ...(one ? { description: titleOf(one) } : {}),
        action: { label: t(`team.notice.${notice.kind}.open`), onClick: open },
      });
    };
    notices.forEach(tell);
  }, [items, navigate, t, workspaceId]);

  return null;
}
