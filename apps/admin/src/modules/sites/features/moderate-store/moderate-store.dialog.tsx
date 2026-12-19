import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { Textarea } from "@orvistra/ui/ui/textarea";
import { useState } from "react";
import { type Moderation, useModerateStore } from "./use-moderate-store";

const HINT = "For the audit record. The owner is emailed that it happened, never why.";

const COPY: Record<Moderation, { action: string; title: (slug: string) => string; description: string; done: string; destructive: boolean }> = {
  suspend: {
    action: "Suspend",
    title: (slug) => `Suspend ${slug}?`,
    description: 'Visitors get "no store at this address" at once, and its preview link stops. Nothing is deleted, and lifting the suspension puts the store back as it was.',
    done: "Suspended. The owner has been emailed.",
    destructive: true,
  },
  restore: {
    action: "Lift suspension",
    title: (slug) => `Lift the suspension of ${slug}?`,
    description: "The store goes back to what it was: public again if it was published and its workspace still has its website.",
    done: "The suspension is lifted. The owner has been emailed.",
    destructive: false,
  },
  "take-back": {
    action: "Take address back",
    title: (slug) => `Take the address ${slug} back?`,
    description: "For an address that imitates a name that is someone else's. It is blocked for everyone with no time limit, and this cannot be undone here. The store becomes a draft on a generated address until its owner chooses another and publishes again.",
    done: "The address is blocked. The owner has been emailed.",
    destructive: true,
  },
};

/**
 * Suspends a store, lifts its suspension, or takes its address back, with a reason for the audit
 * record (sites/abuse-controls.md). UI only; see useModerateStore.
 */
export function ModerateStoreDialog({ storeId, slug, action }: { storeId: string; slug: string; action: Moderation }) {
  const [open, setOpen] = useState(false);
  const { form, submit, pending, done, result, close } = useModerateStore(storeId, action);
  const { errors } = form.formState;
  const copy = COPY[action];
  const id = `${action}-reason-${storeId}`;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`${copy.action}: ${slug}`}>
          {copy.action}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{copy.title(slug)}</DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">
              {copy.done}
              {action === "take-back" && result ? (
                <>
                  {" "}
                  The store is now at <bdi dir="ltr">{result.slug}</bdi>.
                </>
              ) : null}
            </p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <Field id={id} label="Reason" hint={HINT} error={errors.reason}>
              <Textarea {...fieldAria(id, { hint: HINT, error: errors.reason })} {...form.register("reason")} />
            </Field>
            <FormError error={errors.root} />
            <DialogFooter>
              <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" variant={copy.destructive ? "destructive" : "default"} loading={pending}>
                {copy.action}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
