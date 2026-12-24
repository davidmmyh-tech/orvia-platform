import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { useState } from "react";
import { DELETE_WORD } from "./delete-account.schema";
import { useDeleteAccount } from "./use-delete-account";

/** Deletes a customer account at once, after staff type the word. UI only; see useDeleteAccount. */
export function DeleteAccountDialog({ accountId, onDeleted }: { accountId: string; onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const { form, submit, pending, reset } = useDeleteAccount(accountId, onDeleted);
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="destructive">Delete account</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this account now?</DialogTitle>
          <DialogDescription>
            The account, its workspaces and everything in them are deleted at once, with no waiting period and no way back. Its plan ends, its people are emailed, and the
            owner's user is deleted too unless they are in another account. Payments are kept.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-4">
          <TextField id="delete-confirm" label={`Type ${DELETE_WORD} to confirm`} dir="ltr" autoComplete="off" error={errors.confirm} {...form.register("confirm")} />
          <FormError error={errors.root} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" loading={pending}>
              Delete for good
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
