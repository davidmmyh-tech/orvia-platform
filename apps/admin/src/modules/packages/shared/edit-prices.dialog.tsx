import { billingPeriods, CURRENCY, formatMoney, periodDiscount } from "@orvistra/content/billing";
import { fieldAria, FormError, useFormMessage } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { useState } from "react";
import { get } from "react-hook-form";
import { PERIOD_LABELS } from "./package-labels";
import type { Package } from "./packages.service";
import { useEditPrices } from "./use-edit-prices";

function CellError({ id, error }: { id: string; error?: { message?: string } }) {
  const text = useFormMessage(error);
  return text ? (
    <p id={`${id}-error`} className="text-[13px] font-semibold text-error">
      {text}
    </p>
  ) : null;
}

/**
 * Every price of a package, one per period, typed as the final amount in EGP. The same dialog on the
 * package's page. UI only; see useEditPrices.
 */
export function EditPricesDialog({ pkg, triggerLabel = "Edit prices" }: { pkg: Package; triggerLabel?: string }) {
  const [open, setOpen] = useState(false);
  const { form, typed, submit, pending, reset } = useEditPrices(pkg, () => setOpen(false));
  const { errors } = form.formState;

  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    setOpen(next);
    if (!next) reset();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{`Prices: ${pkg.name.en || pkg.key}`}</DialogTitle>
          <DialogDescription>
            Type the final amount customers pay; nothing is added or converted. Leave a period empty when it is not sold.
            {pkg.status === "active" && " Saving makes a new version: the landing and new subscribers get it at once; current subscribers keep their price until renewal."}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={errors.root} />
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th scope="col" className="pb-2 text-start font-medium">
                  Period
                </th>
                <th scope="col" className="pb-2 text-start font-medium">
                  {`Price (${CURRENCY})`}
                </th>
              </tr>
            </thead>
            <tbody>
              {billingPeriods.map((period) => (
                <tr key={period} className="align-top">
                  <th scope="row" className="py-2 pe-3 text-start font-normal">
                    {PERIOD_LABELS[period]}
                  </th>
                  {(() => {
                    const id = `price-${period}`;
                    const error = get(errors, period) as { message?: string } | undefined;
                    const discount = periodDiscount(typed, period);
                    return (
                      <td className="space-y-1 py-2 pe-3">
                        <Input inputMode="decimal" dir="ltr" aria-label={`${PERIOD_LABELS[period]}, ${CURRENCY}`} {...fieldAria(id, { error })} {...form.register(period)} />
                        <CellError id={id} error={error} />
                        {discount && <p className="text-xs text-muted-foreground">{`Saves ${String(discount.percent)}% (${formatMoney(discount.saving, CURRENCY, "en")}) against monthly`}</p>}
                      </td>
                    );
                  })()}
                </tr>
              ))}
            </tbody>
          </table>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              Save prices
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
