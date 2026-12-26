import { errorKeyOf } from "@orvistra/api-client/form";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { useT } from "@/lib/i18n";
import type { Storyboard } from "./brief";
import { SoundEditor } from "./sound-editor";
import { useChangeSound } from "./use-change-sound";

/**
 * Changing the sound of a video in review (videos.md, Sound): its music and its voiceover, edited
 * as in its storyboard, then made again on the video as it is. The video's clips are kept, and it
 * says so: only the sound is made and only that uses credits. UI only; see useChangeSound.
 */
export function ChangeSoundDialog({ workspaceId, taskId, board, onClose }: { workspaceId: string; taskId: string; /** The video's storyboard: the sound it has, and its scenes for its length. */ board: Storyboard; onClose: () => void }) {
  const { t } = useT();
  const change = useChangeSound(workspaceId, taskId, board, onClose);
  return (
    <Dialog open onOpenChange={(open) => !open && !change.sending && onClose()}>
      <DialogContent className="flex max-h-[min(44rem,calc(100dvh-2rem))] flex-col gap-4 sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("team.sound.change.title")}</DialogTitle>
          <DialogDescription>{t("team.sound.change.intro")}</DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            change.submit();
          }}
        >
          <div className="min-h-0 flex-1 overflow-y-auto">
            <SoundEditor value={change.sound} onChange={change.setSound} options={change.options?.sound} seconds={change.seconds} disabled={change.sending} />
          </div>
          {/* Always there, so a refusal moves nothing. */}
          <p role="alert" className="min-h-5 text-[13px] font-semibold text-error">
            {change.error ? t(errorKeyOf(change.error)) : ""}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" loading={change.sending}>
              {t("team.sound.change.send")}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={change.sending} onClick={onClose}>
              {t("team.review.cancel")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
