import { errorKeyOf } from "@orvistra/api-client/form";
import { formatNumber } from "@orvistra/content";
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
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { LineOffer } from "../../shared/billing.service";
import { useBillingFormat } from "../../shared/use-billing-format";
import { useBuyLine } from "./use-buy-line";

type Props = {
  accountId: string;
  /** An offer that can be bought: it has a price and today's charge. */
  offer: LineOffer & { monthlyPrice: number; charge: NonNullable<LineOffer["charge"]> };
  simulated: boolean;
  /** Opened on arrival ("Buy more" at the workspace limit). */
  startOpen?: boolean;
  onClosed?: () => void;
};

/** One more slot: what it costs a month, what is paid today for the days left, pay. Cannot close while it waits. UI only; see useBuyLine. */
export function BuyLineDialog({ accountId, offer, simulated, startOpen = false, onClosed }: Props) {
  const { t, locale } = useT();
  const { money, date } = useBillingFormat();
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
  const { buy, pending, error, reset } = useBuyLine(accountId, offer.feature, close);
  const onOpenChange = (next: boolean) => {
    if (!next && pending) return;
    if (next) {
      reset();
      setOpen(true);
    } else close();
  };
  const today = money(offer.charge.amount, offer.currency);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          {t(`billing.lines.add.${offer.feature}`)}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`billing.lines.buy.title.${offer.feature}`)}</DialogTitle>
          <DialogDescription>
            {t(`billing.lines.buy.body.${offer.feature}`, {
              price: money(offer.monthlyPrice, offer.currency),
            })}
          </DialogDescription>
        </DialogHeader>
        <p>
          {t("billing.lines.buy.today", {
            price: today,
            days: formatNumber(offer.charge.days, locale),
            date: offer.paidUntil ? date(offer.paidUntil) : "",
          })}
        </p>
        {simulated && (
          <Alert variant="warning">
            <AlertDescription>{t("billing.confirm.test")}</AlertDescription>
          </Alert>
        )}
        {error != null && (
          <Alert variant="destructive">
            <AlertDescription>{t(errorKeyOf(error))}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button loading={pending} onClick={buy}>
            {t("billing.confirm.pay", { price: today })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
