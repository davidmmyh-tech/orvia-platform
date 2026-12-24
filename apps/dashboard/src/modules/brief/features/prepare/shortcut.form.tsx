import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@orvistra/ui/ui/dialog";
import { Textarea } from "@orvistra/ui/ui/textarea";
import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";
import { CAPS } from "../../shared/brief-options";
import type { useShortcut } from "./use-brief";

/**
 * The one box of "Tell us about your business", with its button, on the page. What was typed stays
 * in it after the brief is filled, so the person can change it and fill again; filling again asks
 * first, as it replaces what is there. UI only; see useShortcut.
 */
export function ShortcutForm({
  shortcut,
  disabled,
  secondary,
}: {
  shortcut: ReturnType<typeof useShortcut>;
  /** Something on the page is open. */
  disabled: boolean;
  /** Another way on, before the main button: "fill it in yourself" on an empty brief. */
  secondary?: ReactNode;
}) {
  const { t } = useT();
  const { form, submit, pending, again, asking, confirm, cancel } = shortcut;
  const { errors } = form.formState;
  const id = "brief-shortcut-text";
  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <Field id={id} label={t("brief.shortcut.text")} hint={t("brief.shortcut.hint")} error={errors.text}>
        <Textarea
          {...fieldAria(id, { hint: t("brief.shortcut.hint"), error: errors.text })}
          rows={again ? 6 : 8}
          dir="auto"
          maxLength={CAPS.draftMax}
          {...form.register("text")}
        />
      </Field>
      <FormError error={errors.root} />
      <div className="flex flex-wrap justify-end gap-2">
        {secondary}
        <Button type="submit" disabled={disabled} loading={pending}>
          {t(again ? "brief.shortcut.again" : "brief.shortcut.submit")}
        </Button>
      </div>
      <Dialog open={asking} onOpenChange={(open) => !open && cancel()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("brief.shortcut.again.title")}</DialogTitle>
            <DialogDescription>{t("brief.shortcut.again.body")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={cancel}>
              {t("brief.cancel")}
            </Button>
            <Button type="button" onClick={confirm}>
              {t("brief.shortcut.again")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
