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
import { FormError, TextField } from "@orvia/ui/app/form-field";
import { GeneratedPassword } from "../../shared/generated-password";
import type { StaffAccount } from "../../shared/staff-query";
import { useResetPassword } from "./use-reset-password";

/** Replaces a password (they cannot be retrieved) and signs the person out everywhere. UI only; see useResetPassword. */
export function ResetPasswordDialog({ account }: { account: StaffAccount }) {
  const [open, setOpen] = useState(false);
  const { form, submit, pending, result, clear } = useResetPassword(account);
  const names = { name: account.displayName };

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return; // stays open until the save answers
    setOpen(next);
    if (!next) clear();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Reset password
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{`New password for ${names.name}`}</DialogTitle>
          <DialogDescription>{`This signs ${names.name} out everywhere. Passwords can't be retrieved, only replaced.`}</DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-4">
            <p>New password set.</p>
            {result.generatedPassword && <GeneratedPassword password={result.generatedPassword} />}
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={form.formState.errors.root} />
            <TextField
              id="reset-password"
              label="Password (optional)"
              hint="Leave empty to generate one. At least 12 characters."
              error={form.formState.errors.password}
              type="password"
              autoComplete="new-password"
              dir="ltr"
              {...form.register("password")}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                Set new password
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
