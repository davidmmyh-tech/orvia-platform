import { Field, fieldAria, FormError, TextField } from "@orvistra/ui/app/form-field";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@orvistra/ui/ui/select";
import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { StorePage } from "../../shared/pages.service";
import { NEW_PAGE_TITLE_MAX } from "./new-page.schema";
import { useNewPage, usePageCampaigns } from "./use-pages";

/** Starts a page: what it is for and its title. The editor opens with it. UI only; see useNewPage. */
export function NewPageDialog(props: {
  workspaceId: string;
  language: "en" | "ar";
  onCreated: (page: StorePage) => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && setOpen(next)}>
      <DialogTrigger asChild>
        <Button>
          <Plus aria-hidden />
          {t("pages.new.open")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("pages.new.open")}</DialogTitle>
          <DialogDescription>{t("pages.new.intro")}</DialogDescription>
        </DialogHeader>
        <NewPageForm {...props} onBusy={setBusy} onCancel={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function NewPageForm({
  workspaceId,
  language,
  onCreated,
  onBusy,
  onCancel,
}: {
  workspaceId: string;
  language: "en" | "ar";
  onCreated: (page: StorePage) => void;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
}) {
  const { t } = useT();
  const { form, submit, pending } = useNewPage(workspaceId, language, onCreated);
  const campaigns = usePageCampaigns(workspaceId);
  // The dialog cannot be closed while the page is being made.
  useEffect(() => onBusy(pending), [onBusy, pending]);
  const { errors } = form.formState;
  const kind = form.watch("kind");
  return (
    <form className="space-y-5" onSubmit={submit} noValidate>
      <FormError error={errors.root} />
      <TextField
        id="new-page-title"
        label={t("pages.new.title")}
        hint={t("pages.new.title.hint")}
        dir="auto"
        maxLength={NEW_PAGE_TITLE_MAX}
        error={errors.title}
        {...form.register("title")}
      />
      <Field id="new-page-kind" label={t("pages.new.kind")} hint={t(`pages.kind.${kind}.hint`)}>
        <Controller
          control={form.control}
          name="kind"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger
                {...fieldAria("new-page-kind", { hint: t(`pages.kind.${kind}.hint`) })}
                className="w-full"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="extra">{t("pages.kind.extra")}</SelectItem>
                <SelectItem value="campaign">{t("pages.kind.campaign")}</SelectItem>
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      {kind === "campaign" &&
        (campaigns.failed ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center gap-3">
              <span>{t("pages.choices.failed")}</span>
              <Button type="button" variant="outline" size="sm" onClick={campaigns.retry}>
                {t("common.retry")}
              </Button>
            </AlertDescription>
          </Alert>
        ) : (
          <Field
            id="new-page-campaign"
            label={t("pages.new.campaign")}
            hint={campaigns.items.length === 0 ? t("pages.new.campaign.none") : undefined}
            error={errors.campaignId}
          >
            <Controller
              control={form.control}
              name="campaignId"
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={campaigns.items.length === 0}
                >
                  <SelectTrigger
                    {...fieldAria("new-page-campaign", { error: errors.campaignId })}
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {campaigns.items.map((campaign) => (
                      <SelectItem key={campaign.id} value={campaign.id}>
                        {campaign.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </Field>
        ))}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" loading={pending}>
          {t("pages.new.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
