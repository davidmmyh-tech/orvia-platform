import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Badge } from "@orvistra/ui/ui/badge";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { HomeEmpty, HomeFailed, HomeLink, HomeLoading, HomeSection } from "@/lib/home/home-parts";
import { useT } from "@/lib/i18n";
import { taskListQuery } from "../../shared/task-queries";
import { TaskReviewDialog } from "../../shared/task-review.dialog";
import type { TaskWork } from "../../shared/task.service";

/** How many of what waits are listed on the home; the rest are counted, with the way to all of them. */
export const NEEDS_YOU_SHOWN = 5;

/**
 * On a workspace's home (workspace-home.md): what the team made that waits for the person, newest
 * first, each opening its review in place. UI only.
 */
export function NeedsYou({ workspaceId, className }: { workspaceId: string; className?: string }) {
  const { t, locale } = useT();
  const list = useQuery(taskListQuery(workspaceId, { group: "needs_you" }));
  const [open, setOpen] = useState<TaskWork | null>(null);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  const count = new Intl.NumberFormat(locale);
  const shown = list.data?.items.slice(0, NEEDS_YOU_SHOWN) ?? [];
  const more = list.data ? Math.max(list.data.needsYou, list.data.items.length) - shown.length : 0;

  return (
    <HomeSection
      framed
      className={className}
      title={t("home.needsYou.title")}
      action={
        <div className="flex items-center gap-2">
          {list.data && list.data.needsYou > 0 && <Badge variant="warn">{t("home.needsYou.count", { count: count.format(list.data.needsYou) })}</Badge>}
          <HomeLink to="/w/$workspaceId/team/tasks" params={{ workspaceId }} search={{ group: "needs_you" }}>
            {t("home.seeAll")}
          </HomeLink>
        </div>
      }
    >
      {list.isPending ? (
        <HomeLoading label={t("home.needsYou.loading")} />
      ) : list.isError ? (
        <HomeFailed what={t("home.needsYou.failed")} error={list.error} retry={() => void list.refetch()} />
      ) : shown.length === 0 ? (
        <HomeEmpty text={t("home.needsYou.empty")} hint={t("home.needsYou.empty.hint")} />
      ) : (
        <ul className="-mx-2 divide-y divide-border">
          {shown.map((task) => (
            <li key={task.taskId}>
              <button type="button" onClick={() => setOpen(task)} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-2 py-2.5 text-start hover:bg-subtle focus-visible:outline-2 focus-visible:outline-primary">
                <AgentAvatar id={task.role} size={32} />
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block truncate text-sm font-medium" dir="auto">
                    {task.what}
                  </span>
                  <span className="block truncate text-[13px] text-muted-foreground">{[t(`roles.${task.role}.name`), task.campaignTitle, when.format(new Date(task.updatedAt))].filter(Boolean).join(" · ")}</span>
                </span>
                <Badge variant={task.status === "failed" ? "bad" : "warn"}>{t(`team.task.status.${task.status}`)}</Badge>
              </button>
            </li>
          ))}
          {more > 0 && <li className="px-2 pt-3 text-[13px] text-muted-foreground">{t("home.needsYou.more", { count: count.format(more) })}</li>}
        </ul>
      )}
      {open && <TaskReviewDialog workspaceId={workspaceId} taskId={open.taskId} roleId={open.role} onClose={() => setOpen(null)} />}
    </HomeSection>
  );
}
