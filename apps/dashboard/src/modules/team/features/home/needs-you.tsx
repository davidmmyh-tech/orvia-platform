import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Badge } from "@orvistra/ui/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { HomeEmpty, HomeFailed, HomeLink, HomeLoading, HomeSection } from "@/lib/home/home-parts";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import { taskListQuery } from "../../shared/task-queries";
import { TaskReviewDialog } from "../../shared/task-review.dialog";
import { TaskStatusBadge } from "../../shared/task-status";
import type { TaskWork } from "../../shared/task.service";
import type { RoleId } from "../../shared/team.service";

/** How many of what waits are listed on the home; the rest are counted, with the way to all of them. */
export const NEEDS_YOU_SHOWN = 5;

/**
 * Something else that waits for the person, which is not a task: counted by the module that owns
 * it and handed in by the route (the Store manager's product drafts, a proposal for the store's
 * site, the pages the team wrote that are not published). A row with its count and the way there.
 */
export interface WaitingRow {
  id: string;
  /** The role whose work it is. */
  role: RoleId;
  /** What waits, with its count in the words. */
  text: string;
  count: number;
  /** Its page, as a route of the workspace. */
  to: string;
}

/**
 * On a workspace's home (workspace-home.md): everything that waits for the person. The team's
 * tasks that need them (a draft to review, a failed task, one paused for what they can end),
 * newest first, each opening its review in place; then what waits elsewhere (`others`), as counted
 * rows that lead to their pages. The count in the heading is all of it. UI only.
 */
export function NeedsYou({ workspaceId, others = [], className }: { workspaceId: string; others?: readonly WaitingRow[]; className?: string }) {
  const { t, locale } = useT();
  const list = useQuery(taskListQuery(workspaceId, { group: "needs_you" }));
  const [open, setOpen] = useState<TaskWork | null>(null);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const count = new Intl.NumberFormat(locale);
  const shown = list.data?.items.slice(0, NEEDS_YOU_SHOWN) ?? [];
  const more = list.data ? Math.max(list.data.needsYou, list.data.items.length) - shown.length : 0;
  const elsewhere = others.filter((row) => row.count > 0);
  const total = (list.data?.needsYou ?? 0) + elsewhere.reduce((sum, row) => sum + row.count, 0);
  const otherRows = elsewhere.map((row) => (
    <li key={row.id}>
      <Link to={row.to as never} params={{ workspaceId } as never} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-primary">
        <AgentAvatar id={row.role} size={32} />
        <span className="min-w-0 flex-1 text-sm font-medium">{row.text}</span>
        <Badge variant="warn" className="tabular-nums">
          {count.format(row.count)}
        </Badge>
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
      </Link>
    </li>
  ));

  return (
    <HomeSection
      framed
      className={className}
      title={t("home.needsYou.title")}
      action={
        <div className="flex items-center gap-2">
          {total > 0 && <Badge variant="warn">{t("home.needsYou.count", { count: count.format(total) })}</Badge>}
          <HomeLink to="/w/$workspaceId/team/tasks" params={{ workspaceId }} search={{ group: "needs_you" }}>
            {t("home.seeAll")}
          </HomeLink>
        </div>
      }
    >
      {list.isPending ? (
        <HomeLoading label={t("home.needsYou.loading")} />
      ) : list.isError ? (
        <>
          <HomeFailed what={t("home.needsYou.failed")} error={list.error} retry={() => void list.refetch()} />
          {/* What waits elsewhere is still said when the tasks did not load. */}
          {otherRows.length > 0 && <ul className="-mx-2 divide-y divide-border">{otherRows}</ul>}
        </>
      ) : shown.length === 0 && otherRows.length === 0 ? (
        <HomeEmpty text={t("home.needsYou.empty")} hint={t("home.needsYou.empty.hint")} />
      ) : (
        <ul className="-mx-2 divide-y divide-border">
          {shown.map((task) => (
            <li key={task.taskId}>
              <button type="button" onClick={() => setOpen(task)} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2.5 text-start hover:bg-subtle focus-visible:outline-2 focus-visible:outline-primary">
                <AgentAvatar id={task.role} size={32} />
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block truncate text-sm font-medium" dir="auto">
                    {saidDates(task.what)}
                  </span>
                  <span className="block truncate text-[13px] text-muted-foreground">{[t(`roles.${task.role}.name`), task.campaignTitle, when.format(new Date(task.updatedAt))].filter(Boolean).join(" · ")}</span>
                </span>
                <TaskStatusBadge task={task} />
              </button>
            </li>
          ))}
          {more > 0 && <li className="px-2 py-3 text-[13px] text-muted-foreground">{t("home.needsYou.more", { count: count.format(more) })}</li>}
          {otherRows}
        </ul>
      )}
      {open && <TaskReviewDialog workspaceId={workspaceId} taskId={open.taskId} roleId={open.role} onClose={() => setOpen(null)} />}
    </HomeSection>
  );
}
