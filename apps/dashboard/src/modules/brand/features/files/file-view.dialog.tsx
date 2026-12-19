import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { type ReactNode, useState } from "react";
import { useT } from "@/lib/i18n";
import { fileUrl, type WorkspaceFile } from "../../shared/brand.service";

/**
 * A file's picture as a button: pressed, the picture itself (not its thumbnail) opens large in a
 * dialog, under its name and description. `children` is what the button shows: the card's
 * thumbnail. The room the picture takes is kept from its pixel size, so nothing moves when it
 * arrives; a picture that cannot be read says so, with a way to try again.
 */
export function FileViewDialog({
  workspaceId,
  file,
  name,
  className,
  children,
}: {
  workspaceId: string;
  file: WorkspaceFile;
  name: string;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  // A new number reads the picture again after a failure.
  const [attempt, setAttempt] = useState(0);
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={t("brand.files.view.label", { name })}
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
      >
        {children}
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
                {t("brand.files.view.failed")}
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
              <img
                key={attempt}
                src={fileUrl(workspaceId, file, false)}
                alt={name}
                width={file.width ?? undefined}
                height={file.height ?? undefined}
                decoding="async"
                className="h-auto max-h-[70dvh] w-auto max-w-full object-contain"
                onError={() => setFailed(true)}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
