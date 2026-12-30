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
import { PageKindSelect } from "@/modules/team";
import { type PageRunState, useAskDesigner } from "./use-page-run";

interface Props {
  /** The page has something on it: it is written again. */
  again: boolean;
  /** The page has pictures: they stay, and new ones are asked for only if the person says so. */
  hasPictures: boolean;
  run: PageRunState;
  flush: () => Promise<boolean>;
  onClose: () => void;
}

/** Asks the Web designer to write the page, or to write it again (sites/custom-pages.md): what it does, that it uses credits, what kind of page it is, whether the Designer makes pictures for it, and room for a note. UI only. */
export function AskDesignerDialog({ again, hasPictures, run, flush, onClose }: Props) {
  const { t } = useT();
  const { form, submit, pending } = useAskDesigner(run, hasPictures, flush, onClose);
  const { errors } = form.formState;
  const hint = t(again ? "pages.designer.note.hint.again" : "pages.designer.note.hint");
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>
              {t(again ? "pages.designer.title.again" : "pages.designer.title")}
            </DialogTitle>
            <DialogDescription>
              {t(again ? "pages.designer.intro.again" : "pages.designer.intro")}
            </DialogDescription>
          </DialogHeader>
          <Controller
            control={form.control}
            name="kind"
            render={({ field }) => (
              <PageKindSelect
                id="page-designer-kind"
                value={field.value}
                onChange={field.onChange}
                again={again}
              />
            )}
          />
          <Field
            id="page-designer-note"
            label={t(again ? "pages.designer.note.again" : "pages.designer.note")}
            hint={hint}
            error={errors.note}
          >
            <Textarea
              {...fieldAria("page-designer-note", { hint, error: errors.note })}
              rows={4}
              dir="auto"
              {...form.register("note")}
            />
          </Field>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="page-designer-pictures" className="text-sm font-medium">
                {t("pages.designer.pictures.label")}
              </label>
              <Controller
                control={form.control}
                name="pictures"
                render={({ field }) => (
                  <Switch
                    id="page-designer-pictures"
                    aria-describedby="page-designer-pictures-hint"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                  />
                )}
              />
            </div>
            <p id="page-designer-pictures-hint" className="text-[13px] text-muted-foreground">
              {t(
                hasPictures ? "pages.designer.pictures.hint.more" : "pages.designer.pictures.hint",
              )}
            </p>
          </div>
          <FormError error={errors.root} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {t("pages.designer.start")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
