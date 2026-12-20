import { type BillingPeriod, billingPeriods, MAX_PRICE_MINOR } from "@orvistra/content/billing";
import { z } from "zod";
import { amountText, parseAmount } from "./money";
import type { PackagePrice, PriceInput } from "./packages.service";

/**
 * The price list's rules: one text per period, typed as the final amount in EGP. Empty: that
 * period is not sold. Pure; the API checks the same.
 */

const cell = z
  .string()
  .trim()
  .refine((text) => {
    if (text === "") return true;
    const amount = parseAmount(text);
    return amount !== null && amount >= 1 && amount <= MAX_PRICE_MINOR;
  }, "Enter an amount above 0, like 1500 or 49.90.");

export const editPricesSchema = z.object(Object.fromEntries(billingPeriods.map((period) => [period, cell])) as Record<BillingPeriod, typeof cell>);

export type EditPricesValues = z.infer<typeof editPricesSchema>;

export function pricesToValues(prices: PackagePrice[]): EditPricesValues {
  const text = (period: BillingPeriod) => {
    const price = prices.find((p) => p.period === period);
    return price ? amountText(price.amount) : "";
  };
  return Object.fromEntries(billingPeriods.map((period) => [period, text(period)])) as EditPricesValues;
}

/** The filled periods that are amounts. Used for the request and for the discounts shown while typing. */
export function valuesToPrices(values: EditPricesValues): PriceInput[] {
  return billingPeriods.flatMap((period) => {
    const amount = parseAmount(values[period] ?? "");
    return amount !== null && amount >= 1 ? [{ period, amount }] : [];
  });
}
