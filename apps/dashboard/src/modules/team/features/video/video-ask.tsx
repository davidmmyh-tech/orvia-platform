import { errorKeyOf } from "@orvistra/api-client/form";
import { Loader } from "@orvistra/ui/app/loader";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { FlagClosed } from "@/lib/flag-gate";
import { useT } from "@/lib/i18n";
import type { VideoShape } from "../../shared/brief";
import { StoryboardEditor } from "../../shared/storyboard-editor";
import type { TaskWork } from "../../shared/task.service";
import { useVideoAsk } from "./use-video-ask";
import type { PlacePlan } from "./video-ask.schema";

interface VideoAskProps {
  workspaceId: string;
  /** The storage the account has left, for pictures added while asking; null when it has no limit. */
  leftBytes: number | null;
  /** The ask was taken: the task, queued. */
  onAsked: (asked: TaskWork) => void;
  /** Where the form can be left (a dialog): adds a Cancel button beside the ask. */
  onClose?: () => void;
  /** The shape chosen when the form opens: the one that suits the place the video is asked for. Left out: the form's default. */
  shape?: VideoShape;
  /** The form opens asking for a loop: the place plays the video over and over. */
  loop?: boolean;
  /** What the place itself asks the film for: the form opens as its storyboard, and only the product's photos are left to add. */
  plan?: PlacePlan;
}

/**
 * Asking the Videographer for a video (videos.md, The ask), as a form that stands on the studio's
 * page or in a window opened from an editor: a storyboard. Its scenes as rows in the video's order,
 * each a picture brought to life or the product in a setting (drawn from photos of the product
 * itself, with an optional scene example), mixed freely; then its shape, whether it loops, a
 * note for the whole of it and its sound (music, a voiceover). The person makes every choice here; what they leave empty is the only
 * thing the role fills. With videos switched off (`ai_video`) the notice takes the form's place.
 * UI only; see useVideoAsk and StoryboardEditor.
 */
export function VideoAsk(props: VideoAskProps) {
  return (
    <FlagClosed flag="ai_video">
      <VideoAskForm {...props} />
    </FlagClosed>
  );
}

function VideoAskForm({ workspaceId, leftBytes, onAsked, onClose, shape, loop, plan }: VideoAskProps) {
  const { t } = useT();
  const ask = useVideoAsk(workspaceId, onAsked, shape, loop, plan);

  if (ask.options.isPending) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Loader label={t("team.video.ask.loading")} />
      </div>
    );
  }
  if (ask.options.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
          {t("team.video.ask.loadFailed")}
          <Button variant="outline" size="sm" onClick={() => void ask.options.refetch()}>
            {t("team.retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        // The form may stand in a window inside another form (an editor's): only this one is sent.
        event.stopPropagation();
        ask.submit();
      }}
    >
      {/* Always there, so learning it cannot be made now moves nothing. */}
      <p role="status" className="min-h-5 text-[13px] font-semibold">
        {ask.available ? "" : t("team.video.unavailable")}
      </p>

      <StoryboardEditor workspaceId={workspaceId} value={ask.board} onChange={ask.setBoard} library={{ leftBytes }} shapes={ask.shapes.length > 0 ? ask.shapes : undefined} photosMax={ask.photosMax} options={ask.options.data} disabled={ask.asking} />

      <div className="space-y-1 text-[13px]">
        {/* How long it will be, said before it is asked; always there, so adding a scene moves nothing. */}
        <p role="status" className="min-h-5 font-semibold">
          {ask.board.scenes.length > 0 ? t("team.video.length", { seconds: String(ask.seconds) }) : t("team.video.length.none", { seconds: String(ask.secondsPerScene) })}
        </p>
        <p className="text-muted-foreground">{t("team.video.cost")}</p>
      </div>

      {/* Above the button and always there, so a refusal does not move it under the pointer. */}
      <p role="alert" className="min-h-5 text-[13px] font-semibold text-error">
        {ask.problem ? t(`team.brief.problem.${ask.problem}`) : ask.error ? t(errorKeyOf(ask.error)) : ""}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={ask.asking}>
          {t("team.video.ask.send", { role: t("roles.video.name") })}
        </Button>
        {onClose && (
          <Button type="button" variant="outline" disabled={ask.asking} onClick={onClose}>
            {t("team.review.cancel")}
          </Button>
        )}
      </div>
    </form>
  );
}
