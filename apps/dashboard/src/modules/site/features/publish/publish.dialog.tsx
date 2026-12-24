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
import { type PublishAction, usePublish } from "./use-publish";

/**
 * Publishes the store, or takes it back to a draft, after a confirmation: either changes what the
 * public sees at once. Closes when it is done; the page then shows the store's new state. UI only;
 * see usePublish.
 */
export function PublishDialog({
  workspaceId,
  action,
  host,
}: {
  workspaceId: string;
  action: PublishAction;
  host: string;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { run, pending, error, reset } = usePublish(workspaceId, action, () => setOpen(false));

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant={action === "publish" ? "default" : "outline"}>
          {t(`site.publishing.${action}`)}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`site.publishing.${action}.title`)}</DialogTitle>
          <DialogDescription>
            {t(`site.publishing.${action}.description`, { host })}
          </DialogDescription>
        </DialogHeader>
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
          <Button
            variant={action === "publish" ? "default" : "destructive"}
            loading={pending}
            onClick={run}
          >
            {t(`site.publishing.${action}`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
