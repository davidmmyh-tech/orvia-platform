import { FormError, TextField } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { useState } from "react";
import { useVatNote } from "./use-vat-note";

/** The note on what prices include. UI only; see useVatNote. */
export function VatNoteDialog() {
  const [open, setOpen] = useState(false);
  const { form, loading, submit, pending, reset } = useVatNote(() => setOpen(false));
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">VAT note</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>VAT note</DialogTitle>
          <DialogDescription>
            What prices include, shown under prices and on receipts. The system never calculates VAT: the prices you type are what customers pay.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate aria-busy={loading}>
          <FormError error={errors.root} />
          <TextField id="vat-en" label="In English" error={errors.en} {...form.register("en")} />
          <TextField id="vat-ar" label="In Arabic" dir="rtl" lang="ar" error={errors.ar} {...form.register("ar")} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={pending} disabled={loading}>
              Save note
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
