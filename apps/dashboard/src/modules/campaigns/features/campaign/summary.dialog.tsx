import { formatNumber } from "@orvistra/content";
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
import { NotebookText, Pencil } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { Campaign } from "../../shared/campaigns.service";
import { SUMMARY_MAX_WORDS } from "./summary.schema";
import { useSummary } from "./use-summary";

/**
 * The campaign's working summary: what the team reads in place of the older messages. It opens
 * as text; correcting it is one step further, so nothing is changed by accident. UI only; see useSummary.
 */
export function SummaryDialog({ workspaceId, campaign }: { workspaceId: string; campaign: Campaign }) {
  const { t, locale } = useT();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const { form, submit, pending, words, reset } = useSummary(workspaceId, campaign, () =>
    setEditing(false),
  );
  const { errors } = form.formState;
  const counter = t("campaigns.summary.words", {
    count: formatNumber(words, locale),
    max: formatNumber(SUMMARY_MAX_WORDS, locale),
  });

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    setEditing(false);
    reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <NotebookText aria-hidden />
          {t("campaigns.summary.open")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("campaigns.summary.title")}</DialogTitle>
          <DialogDescription>{t("campaigns.summary.description")}</DialogDescription>
        </DialogHeader>
        {editing ? (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={errors.root} />
            <Field
              id="campaign-summary"
              label={t("campaigns.summary.label")}
              hint={counter}
              error={errors.summary}
            >
              <Textarea
                {...fieldAria("campaign-summary", { hint: counter, error: errors.summary })}
                rows={10}
                dir="auto"
                {...form.register("summary")}
              />
            </Field>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditing(false);
                  reset();
                }}
              >
                {t("campaigns.cancel")}
              </Button>
              <Button type="submit" loading={pending}>
                {t("campaigns.summary.save")}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-4">
            {campaign.summary ? (
              <p className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-xl bg-subtle p-4 text-sm" dir="auto">
                {campaign.summary}
              </p>
            ) : (
              <p className="rounded-xl bg-subtle p-4 text-sm text-muted-foreground">
                {t("campaigns.summary.empty")}
              </p>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditing(true)}>
                <Pencil aria-hidden />
                {t(campaign.summary ? "campaigns.summary.edit" : "campaigns.summary.write")}
              </Button>
              <Button onClick={() => onOpenChange(false)}>{t("campaigns.summary.close")}</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
