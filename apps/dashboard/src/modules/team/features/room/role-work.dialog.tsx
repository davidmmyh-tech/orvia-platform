import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Link } from "@tanstack/react-router";
import { History } from "lucide-react";
import { useT } from "@/lib/i18n";
import { TaskWorkCard } from "../../shared/task-work";
import type { RoleId } from "../../shared/team.service";
import { useRoleWork } from "./use-role-work";

/**
 * One role's work (team-roles.md, The room): the drafts that wait for review, each with Approve
 * and Ask for changes, and the way to its whole work history. UI only; see useRoleWork.
 */
export function RoleWorkDialog({ workspaceId, roleId, leadsChat, onClose }: { workspaceId: string; roleId: RoleId; leadsChat: boolean; onClose: () => void }) {
  const { t } = useT();
  const work = useRoleWork(workspaceId, roleId);
  const role = t(`roles.${roleId}.name`);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[min(44rem,calc(100dvh-2rem))] flex-col gap-4 sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <AgentAvatar id={roleId} size={44} />
            <div className="min-w-0 space-y-0.5 text-start">
              <DialogTitle>{t("team.work.title", { role })}</DialogTitle>
              <DialogDescription>{t("team.work.intro")}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {work.isPending ? (
            <div className="flex justify-center py-10">
              <Loader label={t("team.work.loading")} />
            </div>
          ) : work.isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                {t("team.work.loadFailed")}
                <Button variant="outline" size="sm" onClick={() => void work.refetch()}>
                  {t("team.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : work.data.outputs.length === 0 ? (
            <div className="space-y-3 py-8 text-center">
              <p className="text-muted-foreground">{t(leadsChat ? "team.work.empty.lead" : "team.work.none", { role })}</p>
            </div>
          ) : (
            <ul aria-label={t("team.work.title", { role })} className="space-y-3">
              {work.data.outputs.map((output) => (
                <li key={output.taskId}>
                  <TaskWorkCard workspaceId={workspaceId} work={output} />
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <Button asChild variant="outline">
            <Link to="/w/$workspaceId/team/$roleId/work" params={{ workspaceId, roleId }}>
              <History aria-hidden />
              {t("team.work.history")}
            </Link>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
