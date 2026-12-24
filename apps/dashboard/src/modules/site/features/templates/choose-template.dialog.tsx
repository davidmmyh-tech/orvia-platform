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
import type { TemplateKey } from "../../shared/site.service";
import { useChooseTemplate } from "./use-templates";

/** Changes the store's template after a confirmation that says who sees it at once. UI only; see useChooseTemplate. */
export function ChooseTemplateDialog({
  workspaceId,
  templateKey,
  name,
  isPublic,
  onDone,
}: {
  workspaceId: string;
  templateKey: TemplateKey;
  name: string;
  isPublic: boolean;
  onDone: () => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { choose, pending, error, reset } = useChooseTemplate(workspaceId, () => {
    setOpen(false);
    onDone();
  });

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>{t("template.use", { name })}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("template.confirm.title", { name })}</DialogTitle>
          <DialogDescription>
            {t(isPublic ? "template.confirm.public" : "template.confirm.draft")}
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
          <Button loading={pending} onClick={() => choose(templateKey)}>
            {t("template.use", { name })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
