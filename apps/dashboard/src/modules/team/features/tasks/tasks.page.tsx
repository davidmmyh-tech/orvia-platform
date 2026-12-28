import { errorKeyOf } from "@orvistra/api-client/form";
import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { Button } from "@orvistra/ui/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@orvistra/ui/ui/tabs";
import { Loader } from "@orvistra/ui/app/loader";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { saidDates } from "@/lib/said-dates";
import { ROLE_IDS } from "@/lib/roles/role-ids";
import { taskListQuery } from "../../shared/task-queries";
import { TaskReviewDialog } from "../../shared/task-review.dialog";
import { isPaused } from "../../shared/task-rules";
import { TaskStatusBadge } from "../../shared/task-status";
import type { TaskGroup, TaskWork } from "../../shared/task.service";
import type { RoleId } from "../../shared/team.service";

const GROUPS = ["needs_you", "working", "done"] as const;

/**
 * Every task of the team in one place (plan-and-tasks.md, Tasks; plan 15, stage 7): what waits for you
 * first, then what is being made, then done, by role. Each opens its review. A paused task says so
 * and why on its row. The filters are in the address. UI only.
 */
export function TasksPage({ workspaceId, group, role, onFilter }: { workspaceId: string; group: TaskGroup | undefined; role: RoleId | undefined; onFilter: (next: { group?: TaskGroup; role?: RoleId }) => void }) {
  const { t, locale } = useT();
  const list = useQuery(taskListQuery(workspaceId, { ...(group ? { group } : {}), ...(role ? { role } : {}) }));
  const [open, setOpen] = useState<TaskWork | null>(null);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <header className="space-y-1">
        <h1 className="font-display text-2xl font-semibold">{t("team.tasks.title")}</h1>
        <p className="text-muted-foreground">{t("team.tasks.intro")}</p>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={group ?? "all"} onValueChange={(value) => onFilter({ group: value === "all" ? undefined : (value as TaskGroup), role })}>
          <TabsList>
            <TabsTrigger value="all">{t("team.tasks.all")}</TabsTrigger>
            {GROUPS.map((each) => (
              <TabsTrigger key={each} value={each}>
                {t(`team.tasks.group.${each}`)}
                {each === "needs_you" && list.data && list.data.needsYou > 0 ? <span className="ms-1.5 tabular-nums">({list.data.needsYou})</span> : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <Select value={role ?? "all"} onValueChange={(value) => onFilter({ group, role: value === "all" ? undefined : (value as RoleId) })}>
          <SelectTrigger className="w-56" aria-label={t("team.tasks.role")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("team.tasks.everyone")}</SelectItem>
            {ROLE_IDS.filter((id) => id !== "chat").map((id) => (
              <SelectItem key={id} value={id}>
                {t(`roles.${id}.name`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {list.isPending ? (
        <Loader className="py-16" label={t("team.tasks.loading")} />
      ) : list.isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>
              {t("team.tasks.failed")} {t(errorKeyOf(list.error))}
            </span>
            <Button variant="outline" size="sm" onClick={() => void list.refetch()}>
              {t("team.retry")}
            </Button>
          </AlertDescription>
        </Alert>
      ) : list.data.items.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-8 text-center">
          <p className="text-muted-foreground">{t(group || role ? "team.tasks.noMatch" : "team.tasks.empty")}</p>
          {(group || role) && (
            <Button variant="outline" size="sm" onClick={() => onFilter({})}>
              {t("team.tasks.clear")}
            </Button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {list.data.items.map((task) => (
            <li key={task.taskId}>
              <button type="button" onClick={() => setOpen(task)} className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-subtle focus-visible:outline-2 focus-visible:outline-primary">
                <AgentAvatar id={task.role} size={28} />
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block truncate text-sm font-medium" dir="auto">
                    {saidDates(task.what)}
                  </span>
                  <span className="block truncate text-[13px] text-muted-foreground">
                    {[t(`roles.${task.role}.name`), task.campaignTitle, when.format(new Date(task.updatedAt))].filter(Boolean).join(" · ")}
                  </span>
                  {/* Why it is paused, in full: the badge alone does not say what to do. */}
                  {isPaused(task) && task.error && <span className="block text-[13px] font-medium">{t(`team.task.error.${task.error}`)}</span>}
                </span>
                {task.approvedAutomatically && <Badge variant="off">{t("team.tasks.automatic")}</Badge>}
                <TaskStatusBadge task={task} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <TaskReviewDialog workspaceId={workspaceId} taskId={open.taskId} roleId={open.role} onClose={() => setOpen(null)} />}
    </div>
  );
}
