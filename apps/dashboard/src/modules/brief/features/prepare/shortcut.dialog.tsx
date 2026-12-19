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
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { CAPS } from "../../shared/brief-options";
import type { BriefDraft } from "../../shared/brief.service";
import { useShortcut } from "./use-brief";

/**
 * "Tell us about your business": one box, and your team drafts what it can. The draft goes to
 * the page to be checked; nothing is saved here. UI only; see useShortcut.
 */
export function ShortcutDialog({
  workspaceId,
  disabled,
  onDraft,
}: {
  workspaceId: string;
  /** Something on the page is open. */
  disabled: boolean;
  onDraft: (draft: BriefDraft) => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { form, submit, pending, reset } = useShortcut(workspaceId, (draft) => {
    setOpen(false);
    onDraft(draft);
  });
  const { errors } = form.formState;
  const onOpenChange = (next: boolean) => {
    if (!next && pending) return; // stays open until the API answers
    setOpen(next);
    if (!next) reset();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" disabled={disabled}>
          {t("brief.shortcut.open")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("brief.shortcut.title")}</DialogTitle>
          <DialogDescription>{t("brief.shortcut.dialogBody")}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <Field
            id="brief-shortcut-text"
            label={t("brief.shortcut.text")}
            hint={t("brief.shortcut.hint")}
            error={errors.text}
          >
            <Textarea
              {...fieldAria("brief-shortcut-text", { hint: t("brief.shortcut.hint"), error: errors.text })}
              rows={7}
              dir="auto"
              maxLength={CAPS.draftMax}
              {...form.register("text")}
            />
          </Field>
          <FormError error={errors.root} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("brief.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {t("brief.shortcut.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
