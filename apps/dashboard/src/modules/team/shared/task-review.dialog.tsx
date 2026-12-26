import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { useQuery } from "@tanstack/react-query";
import { useT } from "@/lib/i18n";
import { taskWorkQuery } from "./task-queries";
import { TaskWorkCard } from "./task-work";
import type { RoleId } from "./team.service";

/**
 * One task's draft in a window (plan-and-tasks.md, Reviewing a draft), opened from a campaign's
 * plan, the product studio or the video studio: read it, approve it or ask for changes. The window stays open after a decision, showing
 * where the task is now.
 */
export function TaskReviewDialog({ workspaceId, taskId, roleId, onClose }: { workspaceId: string; taskId: string; roleId: RoleId; onClose: () => void }) {
  const { t } = useT();
  const work = useQuery(taskWorkQuery(workspaceId, taskId));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[min(48rem,calc(100dvh-2rem))] flex-col gap-4 sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <AgentAvatar id={roleId} size={44} />
            <div className="min-w-0 space-y-0.5 text-start">
              <DialogTitle>{t("team.review.title", { role: t(`roles.${roleId}.name`) })}</DialogTitle>
              <DialogDescription>{t("team.review.intro")}</DialogDescription>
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
          ) : (
            <TaskWorkCard workspaceId={workspaceId} work={work.data} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
