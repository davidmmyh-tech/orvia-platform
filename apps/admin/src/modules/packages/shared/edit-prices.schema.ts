import { type BillingPeriod, billingPeriods, MAX_PRICE_MINOR, type PriceRegion, priceRegions } from "@orvistra/content/billing";
import { z } from "zod";
import { amountText, parseAmount } from "./money";
import type { PackagePrice, PriceInput } from "./packages.service";

/**
 * The price grid's rules: one text per region and period, typed as the final amount. Empty: that
 * period is not sold in that region. Pure; the API checks the same.
 */

const cell = z
  .string()
  .trim()
  .refine((text) => {
    if (text === "") return true;
    const amount = parseAmount(text);
    return amount !== null && amount >= 1 && amount <= MAX_PRICE_MINOR;
  }, "Enter an amount above 0, like 1500 or 49.90.");

const row = z.object(Object.fromEntries(billingPeriods.map((period) => [period, cell])) as Record<BillingPeriod, typeof cell>);

export const editPricesSchema = z.object(Object.fromEntries(priceRegions.map((region) => [region, row])) as Record<PriceRegion, typeof row>);

export type EditPricesValues = z.infer<typeof editPricesSchema>;

export function pricesToValues(prices: PackagePrice[]): EditPricesValues {
  const text = (region: PriceRegion, period: BillingPeriod) => {
    const price = prices.find((p) => p.region === region && p.period === period);
    return price ? amountText(price.amount) : "";
  };
  return Object.fromEntries(
    priceRegions.map((region) => [region, Object.fromEntries(billingPeriods.map((period) => [period, text(region, period)]))]),
  ) as EditPricesValues;
}

/** The filled cells that are amounts. Used for the request and for the discounts shown while typing. */
export function valuesToPrices(values: EditPricesValues): PriceInput[] {
  return priceRegions.flatMap((region) =>
    billingPeriods.flatMap((period) => {
      const amount = parseAmount(values[region]?.[period] ?? "");
      return amount !== null && amount >= 1 ? [{ region, period, amount }] : [];
    }),
  );
}
