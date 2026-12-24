import { errorKeyOf } from "@orvistra/api-client/form";
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@orvistra/ui/ui/dialog";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useT } from "@/lib/i18n";
import type { DesignRequest } from "../../shared/designs.service";
import { CHANGES_MAX } from "./design-request.schema";
import { ReferenceList } from "./reference-list";
import { useCancelDesign, useDesignChanges } from "./use-design";

/** Confirms cancelling a request before work starts. Cannot close while it is sent. UI only. */
export function CancelDesignDialog({
  workspaceId,
  request,
  onClose,
}: {
  workspaceId: string;
  request: DesignRequest;
  onClose: () => void;
}) {
  const { t } = useT();
  const cancel = useCancelDesign(workspaceId, onClose);
  return (
    <Dialog open onOpenChange={(open) => !open && !cancel.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("design.cancel.title")}</DialogTitle>
          <DialogDescription>
            {t(request.paidWith === "free" ? "design.cancel.body.free" : "design.cancel.body")}
          </DialogDescription>
        </DialogHeader>
        {cancel.isError && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(cancel.error))}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={cancel.isPending} onClick={onClose}>
            {t("design.cancel.keep")}
          </Button>
          <Button
            variant="destructive"
            loading={cancel.isPending}
            onClick={() => cancel.mutate(request.id)}
          >
            {t("design.cancel.confirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The one round of changes: one message, and references if wanted. Cannot close while it is sent. UI only. */
export function DesignChangesDialog({
  workspaceId,
  requestId,
  onClose,
}: {
  workspaceId: string;
  requestId: string;
  onClose: () => void;
}) {
  const { t } = useT();
  const { form, submit, pending } = useDesignChanges(workspaceId, requestId, onClose);
  const { errors } = form.formState;
  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("design.changes.title")}</DialogTitle>
          <DialogDescription>{t("design.changes.intro")}</DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={submit} noValidate>
          <Field id="design-changes" label={t("design.changes.field")} error={errors.changes}>
            <Textarea
              {...fieldAria("design-changes", { error: errors.changes })}
              id="design-changes"
              dir="auto"
              rows={5}
              maxLength={CHANGES_MAX}
              {...form.register("changes")}
            />
          </Field>
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium">{t("design.form.references")}</legend>
            <ReferenceList form={form} idPrefix="design-changes" />
          </fieldset>
          <FormError error={errors.root} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {t("design.changes.send")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
