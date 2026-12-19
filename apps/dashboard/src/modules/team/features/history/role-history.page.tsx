import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { PageLoader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { ApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { roleOutputsQuery } from "../../shared/role-queries";
import { TaskWorkCard } from "../../shared/task-work";
import type { RoleId } from "../../shared/team.service";
import { can, useTeamRole } from "../../shared/use-team-role";

/**
 * One role's work history (team-roles.md, The room): every task it was given across the
 * workspace's campaigns, with where each stands and its latest draft. The role's window in the
 * room shows only what needs review; this page shows the rest too.
 */
export function RoleHistoryPage({ workspaceId, roleId }: { workspaceId: string; roleId: string }) {
  const { t } = useT();
  const work = useQuery(roleOutputsQuery(workspaceId, roleId as RoleId));
  // The role that leads the campaign chats is given no tasks: its empty history says where its work is.
  const leadsChat = can(useTeamRole(workspaceId, roleId as RoleId), "lead_chat");
  const back = (
    <Button asChild variant="ghost" size="sm" className="-ms-2">
      <Link to="/w/$workspaceId/team" params={{ workspaceId }}>
        <ArrowLeft aria-hidden className="rtl:rotate-180" />
        {t("team.history.back")}
      </Link>
    </Button>
  );
  if (work.isPending) return <PageLoader />;
  if (work.isError) {
    const missing = work.error instanceof ApiError && work.error.status === 404;
    return (
      <div className="space-y-4">
        {back}
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            {t(missing ? "team.history.notFound" : "team.work.loadFailed")}
            {!missing && (
              <Button variant="outline" size="sm" onClick={() => void work.refetch()}>
                {t("team.retry")}
              </Button>
            )}
          </AlertDescription>
        </Alert>
      </div>
    );
  }
  const id = roleId as RoleId;
  const role = t(`roles.${id}.name`);
  return (
    <div className="max-w-3xl space-y-5">
      {back}
      <header className="flex items-center gap-3">
        <AgentAvatar id={id} size={44} />
        <div className="min-w-0 space-y-0.5">
          <h1 className="text-2xl font-semibold">{t("team.history.title", { role })}</h1>
          <p className="text-muted-foreground">{t("team.history.intro")}</p>
        </div>
      </header>
      {work.data.outputs.length === 0 ? (
        <div className="space-y-3 rounded-2xl border bg-card px-6 py-10 text-center">
          <p className="text-muted-foreground">{t(leadsChat ? "team.work.empty.lead" : "team.work.empty", { role })}</p>
          <Button asChild variant="outline">
            <Link to="/w/$workspaceId/campaigns" params={{ workspaceId }}>
              {t("team.analysis.open")}
            </Link>
          </Button>
        </div>
      ) : (
        <ul aria-label={t("team.history.title", { role })} className="space-y-3">
          {work.data.outputs.map((output) => (
            <li key={output.taskId} className="rounded-xl bg-card">
              <TaskWorkCard workspaceId={workspaceId} work={output} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
