import { CountryPicker } from "@orvistra/ui/app/country-picker";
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
import { Controller } from "react-hook-form";
import { useBillingCountry } from "./use-billing-country";

/** Staff change an account's billing country, with a reason. UI only; see useBillingCountry. */
export function BillingCountryDialog({
  accountId,
  current,
}: {
  accountId: string;
  current: string;
}) {
  const [open, setOpen] = useState(false);
  const { form, submit, pending, done, reset } = useBillingCountry(accountId, current);
  const { errors } = form.formState;
  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    if (next) reset();
    setOpen(next);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Change billing country
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change the billing country?</DialogTitle>
          <DialogDescription>
            Egypt pays in EGP, every other country in USD. The paid period keeps its price; the next
            renewal uses the new region, and needs a card saved there.
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-4">
            <p role="status">Changed. It applies from the next renewal.</p>
            <DialogFooter>
              <Button onClick={() => onOpenChange(false)}>Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            <FormError error={errors.root} />
            <Controller
              control={form.control}
              name="country"
              render={({ field }) => (
                <Field id="billing-country" label="Country" error={errors.country}>
                  <CountryPicker
                    {...fieldAria("billing-country", { error: errors.country })}
                    value={field.value}
                    onChange={field.onChange}
                  />
                </Field>
              )}
            />
            <Field
              id="billing-country-reason"
              label="Reason (for the audit record)"
              error={errors.reason}
            >
              <Textarea
                {...fieldAria("billing-country-reason", { error: errors.reason })}
                {...form.register("reason")}
              />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                Change
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
