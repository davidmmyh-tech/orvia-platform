/**
 * Pure rules of add-on prices (add-ons-and-credits.md): the caps, reading the stored prices, and an
 * order's total. A missing or malformed price reads as not sold, so it never charges a wrong amount.
 */
import { ADD_ON_FEATURES, type AddOnFeature } from "@/modules/core/entitlements/entitlements.module";

export { ADD_ON_FEATURES, type AddOnFeature };

/** The one row of add-on prices (add-ons-and-credits.md). */
export const ADD_ON_SETTING_ID = "product";

/** The most of one add-on in one purchase. */
export const MAX_ADD_ON_QUANTITY = 100;

/** The largest unit price staff can type, in the smallest unit (as package prices). */
export const MAX_ADD_ON_PRICE = 100_000_000;

/** The largest credit pack. */
export const MAX_PACK_SIZE = 1_000_000;

/** A unit price in piastres; null: not sold. */
export type UnitPrice = number | null;
export type AddOnPrices = Record<AddOnFeature, UnitPrice>;

const isPrice = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0 && (value as number) <= MAX_ADD_ON_PRICE;

/**
 * Stored prices for a list of things sold, as code reads them. A missing or malformed price reads
 * as not sold, so it never charges a wrong amount. The one reader of a stored price list: one-time
 * add-ons here, renewing lines in lines/line-rules.ts.
 */
export function parsePriceList<F extends string>(features: readonly F[], value: unknown): Record<F, UnitPrice> {
  const source = (value ?? {}) as Record<string, unknown>;
  return Object.fromEntries(features.map((feature) => [feature, isPrice(source[feature]) ? source[feature] : null])) as Record<F, UnitPrice>;
}

export const parseAddOnPrices = (value: unknown): AddOnPrices => parsePriceList(ADD_ON_FEATURES, value);

/** What a purchase charges: quantity × the unit price. Never a float, never a conversion. */
export const addOnTotal = (unitPrice: number, quantity: number): number => unitPrice * quantity;
