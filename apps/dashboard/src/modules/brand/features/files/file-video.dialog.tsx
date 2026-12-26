import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Play } from "lucide-react";
import { useState } from "react";
import { videoLength } from "@/lib/files/video-rules";
import { useT } from "@/lib/i18n";
import { fileUrl, type WorkspaceFile } from "../../shared/brand.service";

/**
 * A video the team made, as a button showing its poster, a play mark and its length: pressed, the
 * video opens in a dialog with a player's own controls. Nothing of the video is read before that,
 * and the player reads it in parts as it plays. A video that cannot be played says so, with a way
 * to try again. UI only.
 */
export function FileVideoDialog({ workspaceId, file, name, className }: { workspaceId: string; file: WorkspaceFile; name: string; className?: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  // A new number reads the video again after a failure.
  const [attempt, setAttempt] = useState(0);
  const length = videoLength(file.durationMs);
  const poster = file.hasThumbnail ? fileUrl(workspaceId, file) : undefined;
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={length ? t("brand.files.video.play.length", { name, length }) : t("brand.files.video.play", { name })}
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
      >
        {poster && <img src={poster} alt="" loading="lazy" decoding="async" className="size-full object-contain" />}
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-foreground/70 text-background">
            <Play aria-hidden className="size-5 fill-current" />
          </span>
        </span>
        {length && (
          <span dir="ltr" className="absolute inset-e-2 bottom-2 rounded-md bg-foreground/70 px-1.5 py-0.5 text-[12px] text-background">
            {length}
          </span>
        )}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent closeLabel={t("ui.close")} className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="break-all pe-8" dir="auto">
              {name}
            </DialogTitle>
            <DialogDescription className={file.description ? "wrap-anywhere" : "sr-only"} dir="auto">
              {file.description ?? t(`brand.files.kind.${file.kind}`)}
            </DialogDescription>
          </DialogHeader>
          {failed ? (
            <Alert variant="destructive">
              <AlertDescription className="flex flex-wrap items-center gap-3">
                {t("brand.files.video.failed")}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAttempt(attempt + 1);
                    setFailed(false);
                  }}
                >
                  {t("brand.retry")}
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <div className="flex items-center justify-center overflow-hidden rounded-lg bg-muted">
              <video
                key={attempt}
                src={fileUrl(workspaceId, file, false)}
                poster={poster}
                width={file.width ?? undefined}
                height={file.height ?? undefined}
                controls
                playsInline
                preload="metadata"
                aria-label={name}
                className="h-auto max-h-[70dvh] w-auto max-w-full"
                onError={() => setFailed(true)}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
