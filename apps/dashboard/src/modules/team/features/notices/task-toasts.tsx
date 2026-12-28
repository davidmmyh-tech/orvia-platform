import { toast } from "@orvistra/ui/ui/sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { chatOfAll, useChatWay } from "@/lib/chat-way";
import { pausedTarget, personEnds } from "@/lib/flow/paused-way";
import { workEnded } from "@/lib/flow/work-ended";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import { type ReadyToasts, settleReadyToasts, shortTitle } from "@/lib/notices";
import type { Me } from "@/lib/session";
import { isMoving, taskListQuery, WORK_REFRESH_MS } from "../../shared/task-queries";
import { namedByMake } from "../../shared/task-rules";
import type { TaskWork } from "../../shared/task.service";
import { noticeTarget, type Seen, seenOf, type TaskNotice, taskNotices } from "./task-notice-rules";

/** How often the tasks are read while nothing is being made: soon enough to hear of work a teammate or a plan started. */
const IDLE_REFRESH_MS = 30_000;

/**
 * Tells the person, on any page of the workspace, when the team's work moves (plan-and-tasks.md,
 * Notices): work started, a draft ready for their review, one approved by itself, one that failed,
 * one that is paused, each as a toast with the way to where it is. One paused task says why, and
 * where its reason is credits or a plan and the person may settle that (`account`: their role in
 * the workspace's account), its button leads there instead. A "ready" toast of work asked for in a
 * chat leads to its card there, and is not told to a person looking at that chat; it goes once its draft is answered. It reads the workspace's tasks, often
 * while something is being made and seldom otherwise, and draws nothing itself; work that ended has
 * used credits, so those left are read again with it. Mounted once per
 * workspace by the shell, with `key` the workspace, so another workspace starts from its own tasks.
 */
export function TaskToasts({ workspaceId, account }: { workspaceId: string; account?: Me["accounts"][number] }) {
  const { t } = useT();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { looking, open: openChat } = useChatWay(workspaceId);
  const tasks = useQuery({ ...taskListQuery(workspaceId, {}), refetchInterval: (query) => (query.state.data?.items.some((task) => isMoving(task.status)) ? WORK_REFRESH_MS : IDLE_REFRESH_MS) });
  const seen = useRef<Seen | null>(null);
  const ready = useRef<ReadyToasts>(new Map());
  const items = tasks.data?.items;

  useEffect(() => {
    if (!items) return;
    const notices = taskNotices(seen.current, items);
    seen.current = seenOf(items, seen.current);
    if (notices.some((notice) => notice.kind !== "started")) workEnded(queryClient, workspaceId);
    const titleOf = (task: TaskWork) => {
      const title = task.make && namedByMake(task) ? t(`team.product.make.${task.make}`) : saidDates(task.what);
      return `${t(`roles.${task.role}.name`)}: ${shortTitle(title)}`;
    };
    const tell = (notice: TaskNotice, toastId = `${notice.kind}:${notice.tasks.map((task) => task.taskId).join(",")}`) => {
      const [first] = notice.tasks;
      const one = notice.tasks.length === 1 && first;
      const target = noticeTarget(notice);
      const chatId = notice.kind === "ready" ? chatOfAll(notice.tasks) : null;
      if (chatId && looking(chatId)) return;
      // A campaign's drafts are one card there.
      const open = () => (chatId && first ? openChat(chatId, first.campaignId ?? first.taskId) : void (target.to === "/w/$workspaceId/team/tasks" ? navigate({ to: target.to, params: { workspaceId }, search: target.group ? { group: target.group } : {} }) : navigate({ to: target.to, params: { workspaceId } })));
      // Paused for credits or a plan, and theirs to settle: the button goes there. The brief's way is on the task itself.
      const reason = notice.kind === "paused" && one && personEnds(one.error) ? one.error : null;
      const settle = reason && reason !== "brief_incomplete" && account ? pausedTarget(reason, account) : null;
      const action =
        settle && account && settle.to !== "/w/$workspaceId/brief"
          ? {
              label: t(settle.to === "/accounts/$accountId/billing/plans" ? "billing.banner.choose" : settle.buy ? "billing.credits.topUp" : "nav.billing"),
              onClick: () => void (settle.to === "/accounts/$accountId/billing" ? navigate({ to: settle.to, params: { accountId: account.id }, search: settle.buy ? { buy: "aiCredits" } : {} }) : navigate({ to: settle.to, params: { accountId: account.id }, search: {} as never })),
            }
          : { label: t(`team.notice.${notice.kind}.open`), onClick: open };
      const show = notice.kind === "failed" ? toast.error : notice.kind === "paused" ? toast.warning : toast;
      show(one ? t(`team.notice.${notice.kind}`) : t(`team.notice.${notice.kind}.many`, { count: String(notice.tasks.length) }), {
        // One toast per task and state: read twice, it is told once.
        id: toastId,
        // One paused task says why, in the words its row uses.
        ...(one ? { description: notice.kind === "paused" && one.error ? `${titleOf(one)}. ${t(`team.task.error.${one.error}`)}` : titleOf(one) } : {}),
        action,
      });
      if (notice.kind === "ready") ready.current.set(toastId, notice.tasks.map((task) => task.taskId));
    };
    const inReview = new Set(items.filter((task) => task.status === "in_review").map((task) => task.taskId));
    settleReadyToasts(ready.current, inReview, (toastId, left) => tell({ kind: "ready", tasks: items.filter((task) => left.includes(task.taskId)) }, toastId));
    notices.forEach((notice) => tell(notice));
  }, [account, items, looking, navigate, openChat, queryClient, t, workspaceId]);

  return null;
}
