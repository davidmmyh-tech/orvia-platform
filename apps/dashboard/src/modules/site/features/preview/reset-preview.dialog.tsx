import { errorKeyOf } from "@orvistra/api-client/form";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvistra/ui/ui/dialog";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { useResetPreviewLink } from "./use-preview";

/** Ends the preview link after a confirmation: everyone who has it loses it. UI only; see useResetPreviewLink. */
export function ResetPreviewDialog({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { reset, pending, done, error, close } = useResetPreviewLink(workspaceId);

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost">{t("site.preview.reset")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("site.preview.reset.title")}</DialogTitle>
          <DialogDescription>{t("site.preview.reset.description")}</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">{t("site.preview.reset.done")}</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>{t("site.preview.reset.close")}</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            {error != null && (
              <Alert variant="destructive">
                <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={() => onOpenChange(false)}
              >
                {t("common.cancel")}
              </Button>
              <Button variant="destructive" loading={pending} onClick={reset}>
                {t("site.preview.reset.confirm")}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
