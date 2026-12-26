import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { type ReactNode, useId } from "react";
import { CostNote } from "@/lib/flow/cost-note";
import { useWorkspaceAccount } from "@/lib/flow/use-workspace-account";
import { useT } from "@/lib/i18n";
import { CHANGES_NOTE_MAX } from "./changes.schema";
import { useChangesForm } from "./use-changes-form";

/**
 * What the person wants changed, in their words, on a review card (ai-and-chat.md, Reviewing in
 * the chat): the note, what a kind of work asks beside it (`children`: which part, new pictures),
 * and that it uses credits, with what is left. UI only; see useChangesForm.
 */
export function ChangesForm({ workspaceId, send, onClose, children }: { workspaceId: string; send: (note: string) => Promise<unknown>; onClose: () => void; children?: ReactNode }) {
  const { t } = useT();
  const id = useId();
  const account = useWorkspaceAccount(workspaceId);
  const { form, submit, pending } = useChangesForm(send, onClose);
  const { errors } = form.formState;
  const hint = t("review.changes.note.hint", { max: String(CHANGES_NOTE_MAX) });
  return (
    <form className="space-y-3 border-t border-border pt-3" onSubmit={submit} noValidate>
      <FormError error={errors.root} />
      {children}
      <Field id={id} label={t("review.changes.note")} hint={hint} error={errors.note}>
        <Textarea {...fieldAria(id, { hint, error: errors.note })} rows={3} dir="auto" autoFocus maxLength={CHANGES_NOTE_MAX} {...form.register("note")} />
      </Field>
      <CostNote kind="changes" account={account} />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={pending}>
          {t("review.changes.send")}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={pending} onClick={onClose}>
          {t("review.cancel")}
        </Button>
      </div>
    </form>
  );
}
