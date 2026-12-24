import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orvistra/ui/ui/dialog";
import { Switch } from "@orvistra/ui/ui/switch";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { Controller } from "react-hook-form";
import { useT } from "@/lib/i18n";
import type { PictureOffer } from "./fill.schema";
import { type SiteFillState, useFillForm } from "./use-site-fill";

interface Props {
  /** The one group to write again, with its name in the page's language; null: the whole site. */
  group: { key: string; label: string } | null;
  /** What may be asked of the Designer; null: there is no place for a picture. */
  pictures: PictureOffer | null;
  fill: Pick<SiteFillState, "start">;
  /** Saves what was typed in the editor before the run reads the site. */
  flush: () => Promise<void>;
  onClose: () => void;
}

/**
 * Asks the Web designer to draft the store's site from its brief (sites/fill.md): what it does,
 * that it uses credits, whether the Designer makes pictures too, and room for a note. Closes once the run is asked for; the editor then shows it
 * going. It cannot close while it asks. UI only; see useFillForm.
 */
export function FillDialog({ group, pictures, fill, flush, onClose }: Props) {
  const { t } = useT();
  const { form, submit, pending } = useFillForm(group?.key ?? null, pictures, fill, flush, onClose);
  const { errors } = form.formState;
  const hint = t("site.fill.note.hint");

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>
              {group ? t("site.fill.titleGroup", { group: group.label }) : t("site.fill.title")}
            </DialogTitle>
            <DialogDescription>
              {t(group ? "site.fill.descriptionGroup" : "site.fill.description")}
            </DialogDescription>
          </DialogHeader>
          <Field
            id="site-fill-note"
            label={t("site.fill.note.label")}
            hint={hint}
            error={errors.note}
          >
            <Textarea
              {...fieldAria("site-fill-note", { hint, error: errors.note })}
              rows={3}
              {...form.register("note")}
            />
          </Field>
          {pictures && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-4">
                <label htmlFor="site-fill-pictures" className="text-sm font-medium">
                  {t("site.fill.pictures.label")}
                </label>
                <Controller
                  control={form.control}
                  name="pictures"
                  render={({ field }) => (
                    <Switch
                      id="site-fill-pictures"
                      aria-describedby="site-fill-pictures-hint"
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  )}
                />
              </div>
              <p id="site-fill-pictures-hint" className="text-[13px] text-muted-foreground">
                {t(pictures.replaces ? "site.fill.pictures.replaces" : "site.fill.pictures.empty")}
              </p>
            </div>
          )}
          <FormError error={errors.root} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {t("site.fill.start")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
