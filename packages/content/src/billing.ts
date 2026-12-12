import type { Limit, PackageCard, Price, PricingText, PublicPackage, PublicPackages, PublicTrial, TrialCard } from "./schemas.ts";
import type { Locale } from "./types.ts";

export type { Limit, PackageCard, Price, PricingText, PublicPackage, PublicPackages, PublicTrial, TrialCard };

/**
 * Billing constants and rules shared by the API, the admin, the dashboard and the landing
 * (docs/features/billing/). No zod here, so the landing's browser code can use it; the shapes
 * are in schemas.ts. Prices themselves live in the API's packages module only.
 */

/** Fixed in code. Egypt pays in EGP, every other country in USD; only prices differ. */
export const priceRegions = ["egypt", "global"] as const;
export type PriceRegion = (typeof priceRegions)[number];

export const billingPeriods = ["month_1", "month_3", "month_6", "month_12"] as const;
export type BillingPeriod = (typeof billingPeriods)[number];

export const PERIOD_MONTHS: Record<BillingPeriod, number> = { month_1: 1, month_3: 3, month_6: 6, month_12: 12 };

export const REGION_CURRENCY = { egypt: "EGP", global: "USD" } as const satisfies Record<PriceRegion, string>;
export type BillingCurrency = (typeof REGION_CURRENCY)[PriceRegion];

/** Largest price, in the smallest unit (1,000,000.00). */
export const MAX_PRICE_MINOR = 100_000_000;

/** The region of an ISO 3166-1 country code. Unknown or missing: global. */
export function regionForCountry(country: string | null | undefined): PriceRegion {
  return country?.trim().toUpperCase() === "EG" ? "egypt" : "global";
}

export type PriceCell = { region: PriceRegion; period: BillingPeriod; amount: number };

export type PeriodDiscount = {
  /** What the period saves against paying monthly, in the smallest unit. */
  saving: number;
  /** Whole percent, rounded down so a saving is never overstated. At least 1. */
  percent: number;
};

/**
 * What a longer period saves against the same months at the 1-month price, in one region.
 * Shown, never stored: prices are typed by hand and nothing is derived from a discount.
 * Null when there is no 1-month price in that region, or nothing (or under 1%) is saved.
 */
export function periodDiscount(prices: readonly PriceCell[], region: PriceRegion, period: BillingPeriod): PeriodDiscount | null {
  if (period === "month_1") return null;
  const monthly = prices.find((p) => p.region === region && p.period === "month_1")?.amount;
  const price = prices.find((p) => p.region === region && p.period === period)?.amount;
  if (!monthly || !price) return null;
  const full = monthly * PERIOD_MONTHS[period];
  const saving = full - price;
  if (saving <= 0) return null;
  const percent = Math.floor((saving * 100) / full);
  return percent >= 1 ? { saving, percent } : null;
}

/** First strong isolate and pop: the text between them keeps its own direction. */
const ISOLATE = (text: string) => `\u2068${text}\u2069`;

/**
 * An amount in the smallest unit, as money in the reader's language. Whole amounts show no decimals.
 * Digits are always Latin, so the server and every browser write the same text. In Arabic the
 * currency (`US$`, `ج.م.`) is isolated: without it, right-to-left text moves the `$` to the wrong side.
 */
export function formatMoney(amount: number, currency: string, locale: Locale | "en" | "ar"): string {
  const whole = amount % 100 === 0;
  const parts = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    numberingSystem: "latn",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).formatToParts(amount / 100);
  return parts.map((part) => (locale === "ar" && part.type === "currency" ? ISOLATE(part.value) : part.value)).join("");
}

/** A whole number (a percentage, a count) in the reader's language, with Latin digits like prices. */
export function formatNumber(value: number, locale: Locale | "en" | "ar"): string {
  return new Intl.NumberFormat(locale, { numberingSystem: "latn" }).format(value);
}

