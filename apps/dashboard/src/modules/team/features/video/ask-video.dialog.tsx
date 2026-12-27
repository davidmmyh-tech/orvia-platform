import { AgentAvatar } from "@orvistra/ui/app/agent-avatar";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { errorKeyOf } from "@orvistra/api-client/form";
import { useT } from "@/lib/i18n";
import { TaskWorkCard } from "../../shared/task-work";
import type { VideoPlace } from "./use-video-place";
import { type PlacePlan, shapeFor } from "./video-ask.schema";
import { VideoAsk } from "./video-ask";

/**
 * Asking the Videographer from the place a video is for (videos.md, On the store): a template's
 * video setting or a custom page's video block. One window for the whole of it: the studio's own
 * ask, opened as a loop since a store's page plays its video over and over (the person can switch it off); then the work as it moves (it can be closed, the work goes on); then the draft with its
 * player, approved, sent back or discarded as in the studio. Approving here hands the video to
 * the place (`onUse`) and closes; `approveNote` is the place's own words for what approving does
 * there, said before it is done. With videos switched off the notice stands in the ask's place.
 * UI only; see useVideoPlace.
 */
export function AskVideoDialog({
  workspaceId,
  leftBytes,
  place,
  ratio,
  plan,
  approveNote,
  onUse,
  onClose,
}: {
  workspaceId: string;
  /** The storage the account has left, for pictures added while asking; null when it has no limit. */
  leftBytes: number | null;
  place: VideoPlace;
  /** The place's proportions, width to height, when it has its own: the shape the form opens with suits them. */
  ratio?: readonly [number, number];
  /** What the place's template asks the film for, where it says: the form opens as that storyboard. */
  plan?: PlacePlan;
  approveNote: string;
  /** The approved video's file: the place shows it now. */
  onUse: (fileId: string) => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const { work } = place;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[min(48rem,calc(100dvh-2rem))] flex-col gap-4 sm:max-w-2xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <AgentAvatar id="video" size={44} />
            <div className="min-w-0 space-y-0.5 text-start">
              <DialogTitle>{t("team.video.place.title", { role: t("roles.video.name") })}</DialogTitle>
              <DialogDescription>{t("team.video.place.intro")}</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <div className="relative min-h-0 flex-1 overflow-y-auto">
          {place.taskId === null ? (
            <VideoAsk workspaceId={workspaceId} leftBytes={leftBytes} shape={shapeFor(ratio)} loop plan={plan} onAsked={place.remember} onClose={onClose} />
          ) : work.isPending ? (
            <div className="flex min-h-64 items-center justify-center">
              <Loader label={t("team.work.loading")} />
            </div>
          ) : work.isError ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  {t("team.work.loadFailed")} {t(errorKeyOf(work.error))}
                </span>
                <Button variant="outline" size="sm" onClick={() => void work.refetch()}>
                  {t("team.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-3">
              {/* Above the work, where the person is not acting: what happens next, or what approving does here. */}
              <p role="status" className="rounded-lg bg-subtle px-3 py-2 text-[13px] font-medium">
                {place.pending === "review" ? approveNote : t(place.pending === "failed" ? "team.video.place.failed" : "team.video.place.making")}
              </p>
              <TaskWorkCard
                workspaceId={workspaceId}
                work={work.data}
                onApproved={(approved) => {
                  if (approved.draft?.fileId) onUse(approved.draft.fileId);
                  place.done();
                  onClose();
                }}
              />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
