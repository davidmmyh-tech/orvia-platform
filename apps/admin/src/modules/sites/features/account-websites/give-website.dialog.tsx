import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useState } from "react";
import { useGiveWebsite } from "./use-give-website";

/**
 * Gives one workspace a website beyond what its plan covers (`given`), or takes a given one back,
 * with a reason for the audit record. UI only; see useGiveWebsite.
 */
export function GiveWebsiteDialog({ accountId, workspaceId, workspaceName, given }: { accountId: string; workspaceId: string; workspaceName: string; given: boolean }) {
  const [open, setOpen] = useState(false);
  const { form, submit, pending, done, close } = useGiveWebsite(accountId, workspaceId, given);
  const { errors } = form.formState;
  const action = given ? "Give a website" : "Take the website back";

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`${action}: ${workspaceName}`}>
          {action}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{given ? `Give ${workspaceName} a website?` : `Take the website back from ${workspaceName}?`}</DialogTitle>
          <DialogDescription>
            {given
              ? "Its store can be published without a paid website slot. It uses none of the account's places, nobody is charged, and it counts only while the account pays for a plan."
              : "If its store is published, it becomes unavailable at once, unless the workspace's own website is switched on. Nothing is deleted."}
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">{given ? "Given." : "Taken back."}</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <Field id="give-website-reason" label="Reason" hint="For the audit record. The customer does not see it." error={errors.reason}>
              <Textarea {...fieldAria("give-website-reason", { hint: "For the audit record. The customer does not see it.", error: errors.reason })} {...form.register("reason")} />
            </Field>
            <FormError error={errors.root} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                {action}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
