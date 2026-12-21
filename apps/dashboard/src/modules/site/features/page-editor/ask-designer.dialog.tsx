import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useT } from "@/lib/i18n";
import { type PageRunState, useAskDesigner } from "./use-page-run";

/** Asks the Web designer to write the page, or to write it again (sites/custom-pages.md): what it does, that it uses credits, and room for a note. UI only. */
export function AskDesignerDialog({ again, run, flush, onClose }: { /** The page has something on it: it is written again. */ again: boolean; run: PageRunState; flush: () => Promise<boolean>; onClose: () => void }) {
  const { t } = useT();
  const { form, submit, pending } = useAskDesigner(run, flush, onClose);
  const { errors } = form.formState;
  const hint = t(again ? "pages.designer.note.hint.again" : "pages.designer.note.hint");
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="space-y-5">
          <DialogHeader>
            <DialogTitle>{t(again ? "pages.designer.title.again" : "pages.designer.title")}</DialogTitle>
            <DialogDescription>{t(again ? "pages.designer.intro.again" : "pages.designer.intro")}</DialogDescription>
          </DialogHeader>
          <Field id="page-designer-note" label={t(again ? "pages.designer.note.again" : "pages.designer.note")} hint={hint} error={errors.note}>
            <Textarea {...fieldAria("page-designer-note", { hint, error: errors.note })} rows={4} dir="auto" {...form.register("note")} />
          </Field>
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
