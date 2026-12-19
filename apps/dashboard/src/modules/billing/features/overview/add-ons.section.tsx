import { Alert, AlertDescription } from "@orvistra/ui/ui/alert";
import { Badge } from "@orvistra/ui/ui/badge";
import { useT } from "@/lib/i18n";
import type { AddOnOffer, AddOnFeature } from "../../shared/billing.service";
import { useAddOnText } from "../../shared/use-add-on-text";
import { useBillingFormat } from "../../shared/use-billing-format";
import { BuyAddOnDialog } from "./buy-add-on.dialog";
import { useAddOns } from "./use-add-ons";

const buyable = (offer: AddOnOffer): offer is AddOnOffer & { unitPrice: number } =>
  offer.unavailable === null && offer.unitPrice !== null;

/**
 * Adding to the plan: each limited feature with its price and, for the owner, "Add more"; then
 * what was bought. Hidden while buying is closed and nothing was bought. UI only.
 */
export function AddOnsSection({
  accountId,
  isOwner,
  buy = null,
  onBuyClosed,
}: {
  accountId: string;
  isOwner: boolean;
  buy?: AddOnFeature | null;
  onBuyClosed?: () => void;
}) {
  const { t } = useT();
  const { money, date } = useBillingFormat();
  const amount = useAddOnText();
  const addOns = useAddOns(accountId);
  if (!addOns.data) return null;
  const { offers, bought, open, paymentsOpen, simulated } = addOns.data;
  const forSale = open && paymentsOpen ? offers.filter(buyable) : [];
  // "Buy more" led here, but that add-on is not on sale now: say so rather than nothing.
  const notOnSale = buy !== null && isOwner && !forSale.some((offer) => offer.feature === buy);
  if (forSale.length === 0 && bought.length === 0 && !notOnSale) return null;

  return (
    <div id="add-ons" className="space-y-3">
      <h2 className="font-semibold">{t("billing.addOns.title")}</h2>
      {notOnSale && (
        <Alert>
          <AlertDescription>{t("billing.addOns.notOnSale")}</AlertDescription>
        </Alert>
      )}
      {forSale.length > 0 && (
        <ul className="divide-y rounded-md border">
          {forSale.map((offer) => (
            <li
              key={offer.feature}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
            >
              <div>
                <p className="font-medium">{t(`billing.addOns.offer.${offer.feature}`)}</p>
                <p className="text-[13px] text-muted-foreground">
                  {t(`billing.addOns.each.${offer.feature}`, {
                    price: money(offer.unitPrice, offer.currency),
                  })}
                </p>
              </div>
              {isOwner && (
                <BuyAddOnDialog
                  accountId={accountId}
                  offer={offer}
                  simulated={simulated}
                  startOpen={buy === offer.feature}
                  onClosed={buy === offer.feature ? onBuyClosed : undefined}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {bought.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-[13px] font-medium text-muted-foreground">
            {t("billing.addOns.bought")}
          </h3>
          <ul className="space-y-1">
            {bought.map((addOn) => (
              <li key={addOn.id} className="flex flex-wrap items-center gap-2">
                <span>{amount(addOn)}</span>
                <span className="text-[13px] text-muted-foreground">
                  {t("billing.addOns.boughtOn", { date: date(addOn.boughtAt) })}
                </span>
                {addOn.removedAt && <Badge variant="outline">{t("billing.addOns.removed")}</Badge>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
