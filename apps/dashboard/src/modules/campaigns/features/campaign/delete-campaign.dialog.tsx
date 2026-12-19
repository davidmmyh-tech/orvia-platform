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
import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";

/** Asks before a campaign is deleted, and says so when the API refused. UI only; see useCampaign. */
export function DeleteCampaignDialog({
  pending,
  error,
  onDelete,
  onClose,
}: {
  pending: boolean;
  /** An errorCode to show, when deleting failed. */
  error: string | null;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) onClose();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={t("campaigns.delete")}>
          <Trash2 aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("campaigns.delete.title")}</DialogTitle>
          <DialogDescription>{t("campaigns.delete.body")}</DialogDescription>
        </DialogHeader>
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{t(`error.${error}` as never)}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("campaigns.cancel")}
          </Button>
          <Button variant="destructive" loading={pending} onClick={onDelete}>
            <Trash2 aria-hidden />
            {t("campaigns.delete.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
