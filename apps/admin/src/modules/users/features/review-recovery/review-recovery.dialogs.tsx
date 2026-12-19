import { errorText } from "@/lib/error-text";
import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { Label } from "@orvistra/ui/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@orvistra/ui/ui/select";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Controller } from "react-hook-form";
import { customerAccountsQuery } from "../../shared/customers-queries";
import { REJECTION_LABELS, REJECTIONS } from "../../shared/customer-labels";
import type { RecoveryRequest } from "../../shared/users.service";
import { useApproveRecovery, useLinkRecovery, useRejectRecovery, useUnlinkRecovery } from "./use-review-recovery";

/** UI only; the hooks are in use-review-recovery.ts. Staff admins only (the page and the API check). */

function useDialog(pending: boolean, reset: () => void) {
  const [open, setOpen] = useState(false);
  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };
  return { open, onOpenChange };
}

/** Find the account the answers describe, then link: its owner's current address is warned. */
export function LinkRecoveryDialog({ request }: { request: RecoveryRequest }) {
  const { link, pending, done, error, reset } = useLinkRecovery(request.id);
  const { open, onOpenChange } = useDialog(pending, reset);
  const [typed, setTyped] = useState(request.oldEmail ?? "");
  const [q, setQ] = useState("");
  const accounts = useInfiniteQuery({ ...customerAccountsQuery(q), enabled: open && q.length > 0 });
  const items = accounts.data?.pages[0]?.items ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>Link to an account</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Link to an account</DialogTitle>
          <DialogDescription>
            Search for the account the answers describe. Linking emails the owner's current address, and approval opens 24 hours later. At most 3 requests a week per account.
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">Linked. The owner's current address was warned.</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <form
              className="flex items-end gap-2"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                setQ(typed.trim());
              }}
            >
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="link-q">Account</Label>
                <Input id="link-q" autoComplete="off" placeholder="Owner email, owner or workspace name" value={typed} onChange={(event) => setTyped(event.target.value)} />
              </div>
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>
            {error != null && (
              <Alert variant="destructive">
                <AlertDescription>{errorText(error)}</AlertDescription>
              </Alert>
            )}
            {q && accounts.isSuccess && items.length === 0 && <p className="text-sm text-muted-foreground">{`No accounts match "${q}".`}</p>}
            <ul className="space-y-2">
              {items.map((account) => (
                <li key={account.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{account.workspaceNames.join(", ")}</span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {`${account.ownerName} · `}
                      <bdi dir="ltr">{account.ownerEmail}</bdi>
                    </span>
                  </span>
                  <Button size="sm" loading={pending} onClick={() => link(account.id)}>
                    Link
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** A wrong link goes back to waiting. */
export function UnlinkRecoveryButton({ request }: { request: RecoveryRequest }) {
  const { unlink, pending, error } = useUnlinkRecovery(request.id);
  return (
    <div className="space-y-2">
      <Button variant="outline" loading={pending} onClick={unlink}>
        Unlink
      </Button>
      {error != null && <p className="text-sm text-destructive">{errorText(error)}</p>}
    </div>
  );
}

export function ApproveRecoveryDialog({ request, ownerName }: { request: RecoveryRequest; ownerName: string }) {
  const { form, submit, pending, done, reset } = useApproveRecovery(request.id);
  const { open, onOpenChange } = useDialog(pending, reset);
  const { errors } = form.formState;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button>Approve</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Approve this recovery?</DialogTitle>
          <DialogDescription>
            {`${ownerName}'s sign-in email becomes `}
            <bdi dir="ltr">{request.newEmail}</bdi>
            {". Every session ends, a set-password link goes to the new address, and the old address and the team are told."}
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">Approved. The set-password link is on its way.</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={errors.root} />
            <Field id="approve-note" label="Why you're convinced" hint="Kept with the request, for staff only." error={errors.note}>
              <Textarea {...fieldAria("approve-note", { error: errors.note })} {...form.register("note")} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                Approve recovery
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function RejectRecoveryDialog({ request }: { request: RecoveryRequest }) {
  const { form, submit, pending, done, reset } = useRejectRecovery(request.id);
  const { open, onOpenChange } = useDialog(pending, reset);
  const { errors } = form.formState;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">Reject</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reject this request?</DialogTitle>
          <DialogDescription>The person is told only that we could not verify the request, never why.</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">Rejected.</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={errors.root} />
            <Controller
              control={form.control}
              name="reason"
              render={({ field }) => (
                <Field id="reject-reason" label="Reason" error={errors.reason}>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger {...fieldAria("reject-reason", { error: errors.reason })} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {REJECTIONS.map((reason) => (
                        <SelectItem key={reason} value={reason}>
                          {REJECTION_LABELS[reason]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
            <Field id="reject-note" label="Note (optional)" hint="For staff only." error={errors.note}>
              <Textarea {...fieldAria("reject-note", { error: errors.note })} {...form.register("note")} />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="destructive" loading={pending}>
                Reject request
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
