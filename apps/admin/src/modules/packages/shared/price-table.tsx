import { billingPeriods, formatMoney, periodDiscount, priceRegions, REGION_CURRENCY } from "@orvistra/content/billing";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHeader } from "@orvistra/ui/ui/table";
import { PERIOD_LABELS, REGION_LABELS } from "./package-labels";
import type { PackagePrice } from "./packages.service";

/** A package's prices, read-only: region by period, with each longer period's discount. */
export function PriceTable({ prices, caption }: { prices: PackagePrice[]; caption?: string }) {
  return (
    <Table>
      {caption && <caption className="sr-only">{caption}</caption>}
      <TableHeader>
        <TableRow>
          <TableHead>Period</TableHead>
          {priceRegions.map((region) => (
            <TableHead key={region}>{REGION_LABELS[region]}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {billingPeriods.map((period) => (
          <TableRow key={period}>
            <TableRowHeader>{PERIOD_LABELS[period]}</TableRowHeader>
            {priceRegions.map((region) => {
              const price = prices.find((p) => p.region === region && p.period === period);
              const discount = periodDiscount(prices, region, period);
              return (
                <TableCell key={region}>
                  {price ? formatMoney(price.amount, price.currency, "en") : <span className="text-muted-foreground">Not sold</span>}
                  {discount && (
                    <span className="block text-xs text-muted-foreground">{`Saves ${String(discount.percent)}% (${formatMoney(discount.saving, REGION_CURRENCY[region], "en")})`}</span>
                  )}
                </TableCell>
              );
            })}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
