import { priceRegions } from "@orvistra/content/billing";
import { FormError, TextField } from "@orvistra/ui/app/form-field";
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
import { useState } from "react";
import { REGION_LABELS } from "../../shared/package-labels";
import { useVatNotes } from "./use-vat-notes";

/** Each region's note on what its prices include. UI only; see useVatNotes. */
export function VatNotesDialog() {
  const [open, setOpen] = useState(false);
  const { form, loading, submit, pending, reset } = useVatNotes(() => setOpen(false));
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">VAT notes</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>VAT notes</DialogTitle>
          <DialogDescription>
            What each region's prices include, shown under prices. The system never calculates VAT:
            the prices you type are what customers pay.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-6" onSubmit={submit} noValidate aria-busy={loading}>
          <FormError error={errors.root} />
          {priceRegions.map((region) => (
            <fieldset key={region} className="space-y-3">
              <legend className="text-sm font-semibold">{REGION_LABELS[region]}</legend>
              <TextField
                id={`vat-${region}-en`}
                label="In English"
                error={errors[region]?.en}
                {...form.register(`${region}.en`)}
              />
              <TextField
                id={`vat-${region}-ar`}
                label="In Arabic"
                dir="rtl"
                lang="ar"
                error={errors[region]?.ar}
                {...form.register(`${region}.ar`)}
              />
            </fieldset>
          ))}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={pending} disabled={loading}>
              Save notes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
