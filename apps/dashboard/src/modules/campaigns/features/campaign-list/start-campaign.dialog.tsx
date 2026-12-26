import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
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
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { MAX_GOAL_LENGTH } from "./start-campaign.schema";
import { useStartCampaign } from "./use-start-campaign";

/** "New campaign": the goal, which then opens in the Team chat ready to send. UI only; see useStartCampaign. */
export function StartCampaignDialog({ workspaceId }: { workspaceId: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { form, submit, reset } = useStartCampaign(workspaceId);
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden />
          {t("campaigns.start.open")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("campaigns.start.title")}</DialogTitle>
          <DialogDescription>{t("campaigns.start.description")}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          <Field
            id="campaign-goal"
            label={t("campaigns.start.goal")}
            hint={t("campaigns.start.goal.hint")}
            error={errors.goal}
          >
            <Textarea
              {...fieldAria("campaign-goal", {
                hint: t("campaigns.start.goal.hint"),
                error: errors.goal,
              })}
              rows={4}
              maxLength={MAX_GOAL_LENGTH}
              dir="auto"
              {...form.register("goal")}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("campaigns.cancel")}
            </Button>
            <Button type="submit">
              {t("campaigns.start.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
