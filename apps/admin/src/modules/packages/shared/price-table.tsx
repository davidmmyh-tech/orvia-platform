import { billingPeriods, CURRENCY, formatMoney, periodDiscount } from "@orvistra/content/billing";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { PERIOD_LABELS } from "./package-labels";
import type { PackagePrice } from "./packages.service";

/** A package's prices, read-only: one per period (EGP), with each longer period's discount. */
export function PriceTable({ prices, caption }: { prices: PackagePrice[]; caption?: string }) {
  return (
    <Table>
      {caption && <caption className="sr-only">{caption}</caption>}
      <TableHeader>
        <TableRow>
          <TableHead>Period</TableHead>
          <TableHead>{`Price (${CURRENCY})`}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {billingPeriods.map((period) => {
          const price = prices.find((p) => p.period === period);
          const discount = periodDiscount(prices, period);
          return (
            <TableRow key={period}>
              <TableRowHeader>{PERIOD_LABELS[period]}</TableRowHeader>
              <TableCell>
                {price ? formatMoney(price.amount, price.currency, "en") : <span className="text-muted-foreground">Not sold</span>}
                {discount && <span className="block text-xs text-muted-foreground">{`Saves ${String(discount.percent)}% (${formatMoney(discount.saving, CURRENCY, "en")})`}</span>}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
