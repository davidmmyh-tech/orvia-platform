import { billingPeriods, formatMoney, periodDiscount, priceRegions, REGION_CURRENCY } from "@orvistra/content/billing";
import { fieldAria, FormError, useFormMessage } from "@orvistra/ui/app/form-field";
import { Button } from "@orvistra/ui/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@orvistra/ui/ui/dialog";
import { Input } from "@orvistra/ui/ui/input";
import { useState } from "react";
import { get } from "react-hook-form";
import { PERIOD_LABELS, REGION_LABELS } from "./package-labels";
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
 * Every price of a package, region by period, typed as the final amount. The same dialog on the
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
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{`Prices: ${pkg.name.en || pkg.key}`}</DialogTitle>
          <DialogDescription>
            Type the final amount customers pay; nothing is added or converted. Leave a cell empty when that period is not sold in that region.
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
                {priceRegions.map((region) => (
                  <th key={region} scope="col" className="pb-2 text-start font-medium">
                    {REGION_LABELS[region]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {billingPeriods.map((period) => (
                <tr key={period} className="align-top">
                  <th scope="row" className="py-2 pe-3 text-start font-normal">
                    {PERIOD_LABELS[period]}
                  </th>
                  {priceRegions.map((region) => {
                    const id = `price-${region}-${period}`;
                    const error = get(errors, `${region}.${period}`) as { message?: string } | undefined;
                    const discount = periodDiscount(typed, region, period);
                    return (
                      <td key={region} className="space-y-1 py-2 pe-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">{REGION_CURRENCY[region]}</span>
                          <Input
                            inputMode="decimal"
                            dir="ltr"
                            aria-label={`${REGION_LABELS[region]}, ${PERIOD_LABELS[period]}`}
                            {...fieldAria(id, { error })}
                            {...form.register(`${region}.${period}`)}
                          />
                        </div>
                        <CellError id={id} error={error} />
                        {discount && <p className="text-xs text-muted-foreground">{`Saves ${String(discount.percent)}% (${formatMoney(discount.saving, REGION_CURRENCY[region], "en")}) against monthly`}</p>}
                      </td>
                    );
                  })}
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
