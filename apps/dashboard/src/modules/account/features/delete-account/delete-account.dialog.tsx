import { errorKeyOf } from "@orvia/api-client/form";
import { FormError, TextField } from "@orvia/ui/app/form-field";
import { Loader } from "@orvia/ui/app/loader";
import { Alert, AlertDescription } from "@orvia/ui/ui/alert";
import { Button } from "@orvia/ui/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@orvia/ui/ui/dialog";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import { DeletionSummary } from "../../shared/deletion-summary";
import { useDeleteAccount } from "./use-delete-account";

/** UI only; see useDeleteAccount. Says everything that goes before asking for the password. */
export function DeleteAccountDialog({
  accountId,
  onScheduled,
}: {
  accountId: string;
  onScheduled: () => void;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const { preview, form, submit, pending, reset } = useDeleteAccount(accountId, open, onScheduled);
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    if (next) reset();
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="destructive">{t("account.deleteAccount.open")}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("account.deleteAccount.title")}</DialogTitle>
          <DialogDescription>{t("account.deleteAccount.description")}</DialogDescription>
        </DialogHeader>
        {preview.isPending && <Loader label={t("account.deleteAccount.loading")} />}
        {preview.error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(preview.error))}</AlertDescription>
          </Alert>
        )}
        {preview.data && (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <DeletionSummary deletion={preview.data} />
            <FormError error={errors.root} />
            <TextField
              id="delete-account-password"
              label={t("account.deleteAccount.password")}
              error={errors.password}
              type="password"
              autoComplete="current-password"
              dir="ltr"
              {...form.register("password")}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="destructive" loading={pending}>
                {t("account.deleteAccount.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
