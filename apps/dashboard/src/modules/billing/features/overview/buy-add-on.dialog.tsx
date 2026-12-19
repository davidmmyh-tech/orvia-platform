import { Field, fieldAria, FormError } from "@orvistra/ui/app/form-field";
import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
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
import { Input } from "@orvistra/ui/ui/input";
import { formatNumber } from "@orvistra/content";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { AddOnOffer } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";
import { MAX_QUANTITY, totalFor } from "./buy-add-on.schema";
import { useBuyAddOn } from "./use-buy-add-on";

type Props = {
  accountId: string;
  /** An offer that can be bought: it has a price. */
  offer: AddOnOffer & { unitPrice: number };
  simulated: boolean;
  /** Opened on arrival ("Buy more" at a limit). */
  startOpen?: boolean;
  onClosed?: () => void;
};

/** Choose how many, see the total, pay. Cannot close while it waits. UI only; see useBuyAddOn. */
export function BuyAddOnDialog({
  accountId,
  offer,
  simulated,
  startOpen = false,
  onClosed,
}: Props) {
  const { t, locale } = useT();
  const { money } = useBillingFormat();
  const [open, setOpen] = useState(startOpen);
  // Asked for again while the page is showing ("Buy more" from the top bar): open it then too.
  const [asked, setAsked] = useState(startOpen);
  if (startOpen !== asked) {
    setAsked(startOpen);
    if (startOpen) setOpen(true);
  }
  const close = () => {
    setOpen(false);
    onClosed?.();
  };
  const { form, submit, pending, reset } = useBuyAddOn(accountId, offer.feature, close);
  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    if (next) {
      reset();
      setOpen(true);
    } else close();
  };
  const id = `add-on-${offer.feature}`;
  const error = form.formState.errors.quantity;
  const total = totalFor(offer.unitPrice, form.watch("quantity"));
  const unit = money(offer.unitPrice, offer.currency);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {t("billing.addOns.add")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`billing.addOns.title.${offer.feature}`)}</DialogTitle>
          <DialogDescription>
            {offer.feature === "aiCredits"
              ? t("billing.addOns.body.aiCredits", {
                  price: unit,
                  credits: formatNumber(offer.packSize ?? 0, locale),
                })
              : t(`billing.addOns.body.${offer.feature}`, { price: unit })}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit} noValidate>
          <FormError error={form.formState.errors.root} />
          <Field id={id} label={t(`billing.addOns.quantity.${offer.feature}`)} error={error}>
            <Input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_QUANTITY}
              className="w-32"
              {...fieldAria(id, { error })}
              {...form.register("quantity", { valueAsNumber: true })}
            />
          </Field>
          {simulated && (
            <Alert variant="warning">
              <AlertDescription>{t("billing.confirm.test")}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" loading={pending}>
              {total === null
                ? t("billing.addOns.pay")
                : t("billing.confirm.pay", { price: money(total, offer.currency) })}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
