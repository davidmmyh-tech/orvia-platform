/**
 * Pure rules of add-on prices (add-ons-and-credits.md): the caps, reading the stored prices, and an
 * order's total. A missing or malformed price reads as not sold, so it never charges a wrong amount.
 */
import type { PriceRegion } from "@/generated/prisma/enums";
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

/** A unit price per region; null: not sold there. */
export type RegionPrices = Record<PriceRegion, number | null>;
export type AddOnPrices = Record<AddOnFeature, RegionPrices>;

const NONE: RegionPrices = { egypt: null, global: null };
const isPrice = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0 && (value as number) <= MAX_ADD_ON_PRICE;

/**
 * Stored prices for a list of things sold, as code reads them. A missing or malformed price reads
 * as not sold, so it never charges a wrong amount. The one reader of a stored price list: one-time
 * add-ons here, renewing lines in lines/line-rules.ts.
 */
export function parsePriceList<F extends string>(features: readonly F[], value: unknown): Record<F, RegionPrices> {
  const source = (value ?? {}) as Record<string, Partial<Record<PriceRegion, unknown>> | undefined>;
  return Object.fromEntries(
    features.map((feature) => {
      const row = source[feature] ?? NONE;
      return [feature, { egypt: isPrice(row.egypt) ? row.egypt : null, global: isPrice(row.global) ? row.global : null }];
    }),
  ) as Record<F, RegionPrices>;
}

export const parseAddOnPrices = (value: unknown): AddOnPrices => parsePriceList(ADD_ON_FEATURES, value);

/** What a purchase charges: quantity × the unit price. Never a float, never a conversion. */
export const addOnTotal = (unitPrice: number, quantity: number): number => unitPrice * quantity;
