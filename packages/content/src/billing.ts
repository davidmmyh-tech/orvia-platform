import type { Limit, PackageCard, Price, PricingText, PublicExtras, PublicPackage, PublicFreeAccount, PublicPackages } from "./schemas.ts";
import type { Locale } from "./types.ts";

export type { Limit, PackageCard, Price, PricingText, PublicExtras, PublicPackage, PublicFreeAccount, PublicPackages };

/**
 * Billing constants and rules shared by the API, the admin, the dashboard and the landing
 * (docs/features/billing/). No zod here, so the landing's browser code can use it; the shapes
 * are in schemas.ts. Prices themselves live in the API's packages module only.
 */

export const billingPeriods = ["month_1", "month_3", "month_6", "month_12"] as const;
export type BillingPeriod = (typeof billingPeriods)[number];

export const PERIOD_MONTHS: Record<BillingPeriod, number> = { month_1: 1, month_3: 3, month_6: 6, month_12: 12 };

/** Egypt only (plan 14): the one country (ISO 3166-1), and every price and payment in Egyptian pounds. */
export const COUNTRY = "EG" as const;
export const CURRENCY = "EGP" as const;
export type BillingCurrency = typeof CURRENCY;

/** Largest price, in the smallest unit (1,000,000.00). */
export const MAX_PRICE_MINOR = 100_000_000;

/**
 * The most extra workspaces, and blocks of extra monthly credits, one plan's payment may include
 * (docs/features/billing/renewing-lines.md). Not a limit on selling: they only stop a mistyped
 * number from making a huge bill. The API enforces them; the apps read them to ignore a tampered
 * address before anything is sent.
 */
export const MAX_EXTRA_WORKSPACES = 50;
export const MAX_CREDIT_BLOCKS = 50;

export type PriceCell = { period: BillingPeriod; amount: number };

export type PeriodDiscount = {
  /** What the period saves against paying monthly, in the smallest unit. */
  saving: number;
  /** Whole percent, rounded down so a saving is never overstated. At least 1. */
  percent: number;
};

/**
 * What a longer period saves against the same months at the 1-month price.
 * Shown, never stored: prices are typed by hand and nothing is derived from a discount.
 * Null when there is no 1-month price, or nothing (or under 1%) is saved.
 */
export function periodDiscount(prices: readonly PriceCell[], period: BillingPeriod): PeriodDiscount | null {
  if (period === "month_1") return null;
  const monthly = prices.find((p) => p.period === "month_1")?.amount;
  const price = prices.find((p) => p.period === period)?.amount;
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
 * currency (`ج.م.`, `EGP`) is isolated: without it, right-to-left text moves it to the wrong side.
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


/**
 * A bill's lines as a person reads them: every block of extra credits as one line, with how many
 * there are and what they add and cost together; the rest as they are. The API keeps a line per
 * block.
 */
export function groupCreditBlocks<L extends { feature: string | null; amount: number; credits: number | null }>(lines: readonly L[]): (L & { blocks: number | null })[] {
  const isBlock = (line: L) => line.feature === "aiCredits";
  const blocks = lines.filter(isBlock);
  const together = (line: L) => ({ ...line, blocks: blocks.length, credits: blocks.reduce((sum, each) => sum + (each.credits ?? 0), 0), amount: blocks.reduce((sum, each) => sum + each.amount, 0) });
  return lines.flatMap((line): (L & { blocks: number | null })[] => (!isBlock(line) ? [{ ...line, blocks: null }] : line === blocks[0] ? [together(line)] : []));
}

/** What a quote's lines of one kind come to, as the API priced each. */
export const amountOf = (lines: readonly { feature: string | null; amount: number }[], feature: string): number =>
  lines.reduce((sum, line) => (line.feature === feature ? sum + line.amount : sum), 0);

/**
 * The workspaces to keep after ticking or unticking one: those a quote says stay, with this one
 * added or taken out. The API decides who really stays (kept first, then the oldest).
 */
export function keepAfter(quote: { workspaces: readonly { id: string; stays: boolean }[] }, workspaceId: string, keep: boolean): string[] {
  const staying = quote.workspaces.filter((w) => w.stays && w.id !== workspaceId).map((w) => w.id);
  return keep ? [...staying, workspaceId] : staying;
}

/** What `packageFacts` reads of a package: its options, as the public list answers them. */
export type PackageOptions = {
  includesMarketing: boolean;
  websitesCovered: number;
  includesOwnDomain: boolean;
  customDesigns: number;
  limits: Record<"users" | "workspaces" | "aiCredits" | "storageMb", { unlimited: boolean; max?: number | null }>;
  rollover: { enabled: boolean; cap: number | null };
};

/** One thing a package includes. `max` null: unlimited. */
export type PackageFact =
  | { kind: "marketing" | "ownDomain" }
  | { kind: "websites" | "customDesigns"; count: number }
  | { kind: "users" | "workspaces" | "aiCredits" | "storageMb"; max: number | null }
  | { kind: "rollover"; cap: number };

/**
 * Everything a package includes, in the order it is listed, worked out from its own options: the
 * landing's cards and the dashboard's plans page both list these, each in its own words, so an
 * option staff set is never missing from one of them. A switch that is off and a count of 0 are
 * left out; every limit is listed.
 */
export function packageFacts(pkg: PackageOptions): PackageFact[] {
  const limit = (kind: "users" | "workspaces" | "aiCredits" | "storageMb"): PackageFact => {
    const value = pkg.limits[kind];
    return { kind, max: value.unlimited ? null : (value.max ?? 0) };
  };
  return [
    ...(pkg.includesMarketing ? [{ kind: "marketing" } as const] : []),
    ...(pkg.websitesCovered > 0 ? [{ kind: "websites", count: pkg.websitesCovered } as const] : []),
    ...(pkg.includesOwnDomain ? [{ kind: "ownDomain" } as const] : []),
    ...(pkg.customDesigns > 0 ? [{ kind: "customDesigns", count: pkg.customDesigns } as const] : []),
    limit("users"),
    limit("workspaces"),
    limit("aiCredits"),
    ...(pkg.rollover.enabled && pkg.rollover.cap !== null ? [{ kind: "rollover", cap: pkg.rollover.cap } as const] : []),
    limit("storageMb"),
  ];
}

/**
 * Which wording a counted thing takes: English has two (1 workspace, 2 workspaces), Arabic four
 * (one, two, 3 to 10, and the rest, which is singular again: 11 مساحة عمل). A text that names what
 * it counts has a message per form (`….one`, `….two`, `….few`, `….other`); English writes the
 * last three alike. A text that puts the number after a colon needs none of this.
 */
export function countForm(locale: Locale, count: number): "one" | "two" | "few" | "other" {
  const form = new Intl.PluralRules(locale).select(count);
  return form === "one" || form === "two" || form === "few" ? form : "other";
}
