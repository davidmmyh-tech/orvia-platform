import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { useT } from "@/lib/i18n";
import { useCostForm } from "./use-revenue";

type Props = { workspaceId: string; campaign: { id: string; title: string; cost: number | null }; currency: string; minorUnits: number; onClose: () => void };

/** What a campaign cost, typed by the owner or an admin (commerce/revenue.md). UI only; see useCostForm. */
export function CostDialog({ workspaceId, campaign, currency, minorUnits, onClose }: Props) {
  const { t } = useT();
  const { form, submit, pending } = useCostForm(workspaceId, campaign, minorUnits, onClose);
  const { errors } = form.formState;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("revenue.cost.title", { campaign: campaign.title })}</DialogTitle>
          <DialogDescription>{t("revenue.cost.intro")}</DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={submit} noValidate>
          <TextField id="campaign-cost" label={t("revenue.cost.label", { currency })} hint={t("revenue.cost.hint")} inputMode="decimal" dir="ltr" autoComplete="off" error={errors.cost} {...form.register("cost")} />
          <FormError error={errors.root} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {t("revenue.cost.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
