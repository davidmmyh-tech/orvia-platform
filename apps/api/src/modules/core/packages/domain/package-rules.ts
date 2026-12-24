import { type BillingPeriod, billingPeriods, emptyStringPaths, type PackageCard, type PricingText, pricingTextSchema } from "@orvistra/content";
import type { ErrorDetail } from "@/common/errors/error-response";

/**
 * The packages module's rules (billing/packages-and-prices.md). Pure: no database. The service
 * applies them; the admin repeats the ones a form needs.
 */

export type LocalizedText = { en: string; ar: string };

/** The one VAT note's row (billing.prisma VatNote). */
export const VAT_NOTE_ID = "product";

/** Stored form: unlimited is an explicit flag, never a magic number. */
export type StoredLimit = { unlimited: true } | { unlimited: false; max: number };
export const LIMIT_KEYS = ["users", "workspaces", "aiCredits", "storageMb"] as const;
export type LimitKey = (typeof LIMIT_KEYS)[number];
/** null: not set yet (drafts only). */
export type StoredLimits = Record<LimitKey, StoredLimit | null>;

/** A price in EGP piastres (plan 14: one currency). */
export type PriceInput = { period: BillingPeriod; amount: number };

/** What a version sells, before it is stored. */
export type PackageContent = {
  name: LocalizedText;
  description: LocalizedText;
  limits: StoredLimits;
  rollover: { enabled: boolean; cap: number | null };
  /** Websites the package pays for with no slot (billing/renewing-lines.md). */
  websitesCovered: number;
  /** Whether the package includes the marketing team: the AI team and social posting (plans/12-package-kinds.md). */
  includesMarketing: boolean;
  /** Whether a store may open at the merchant's own domain (sites/own-domains.md). */
  includesOwnDomain: boolean;
  /** Free custom designs it includes, given once per account (sites/custom-designs.md). */
  customDesigns: number;
  prices: PriceInput[];
  /** The landing card's copy around the name and prices. */
  card: PackageCard;
};

/**
 * What a package is, read from its two facts and never stored (plans/12-package-kinds.md):
 * the marketing team, a website, both, or neither (not sellable).
 */
export type PackageKind = "marketing" | "website" | "bundle" | "none";

export function packageKind(content: Pick<PackageContent, "includesMarketing" | "websitesCovered">): PackageKind {
  const website = content.websitesCovered > 0;
  if (content.includesMarketing) return website ? "bundle" : "marketing";
  return website ? "website" : "none";
}

export const MAX_LIMIT = 1_000_000;
/** The most free custom designs a package can include. */
export const MAX_CUSTOM_DESIGNS = 10;
export const KEY_PATTERN = /^[a-z0-9-]{1,40}$/;

export const emptyLimits = (): StoredLimits => ({ users: null, workspaces: null, aiCredits: null, storageMb: null });

/**
 * The limits a version stored, with every limit there is: one that was added after the version
 * was saved (storage) is missing from its row, and reads as not set.
 */
export const storedLimits = (stored: unknown): StoredLimits => ({ ...emptyLimits(), ...(stored !== null && typeof stored === "object" ? (stored as Partial<StoredLimits>) : {}) });

export const emptyCard = (): PackageCard => ({ features: [], cta: { en: "", ar: "" }, highlighted: false });

/** A limit as the admin sends it ({ unlimited, max }), in its stored form. */
export function toStoredLimit(input: { unlimited: boolean; max?: number | null } | null): StoredLimit | null {
  if (input === null) return null;
  return input.unlimited ? { unlimited: true } : { unlimited: false, max: input.max ?? 0 };
}

/** Field problems a save cannot be stored with, whatever the status. */
export function contentProblems(content: Pick<PackageContent, "limits" | "rollover" | "prices">): ErrorDetail[] {
  const problems: ErrorDetail[] = [];
  for (const key of LIMIT_KEYS) {
    const limit = content.limits[key];
    if (limit && !limit.unlimited && (!Number.isInteger(limit.max) || limit.max < 0 || limit.max > MAX_LIMIT)) {
      problems.push({ field: `limits.${key}.max`, rule: "invalid" });
    }
  }
  const { enabled, cap } = content.rollover;
  if (enabled && (cap === null || !Number.isInteger(cap) || cap < 1 || cap > MAX_LIMIT)) problems.push({ field: "rollover.cap", rule: "invalid" });
  // Rollover keeps unused monthly credits: it needs a monthly number to roll over.
  if (enabled && content.limits.aiCredits?.unlimited) problems.push({ field: "rollover.enabled", rule: "invalid" });
  const seen = new Set<string>();
  content.prices.forEach((price, index) => {
    const cell = price.period;
    if (seen.has(cell)) problems.push({ field: `prices.${String(index)}`, rule: "duplicate" });
    seen.add(cell);
  });
  return problems;
}

/** What publishing still needs, as field paths. Empty: ready. */
export function missingForPublish(content: PackageContent): string[] {
  const missing: string[] = [];
  for (const field of ["name", "description"] as const) {
    for (const locale of ["en", "ar"] as const) {
      if (!content[field][locale].trim()) missing.push(`${field}.${locale}`);
    }
  }
  for (const key of LIMIT_KEYS) if (content.limits[key] === null) missing.push(`limits.${key}`);
  // A package that includes neither marketing nor a website sells nothing.
  if (packageKind(content) === "none") missing.push("kind");
  if (content.prices.length === 0) missing.push("prices");
  // The card's own lines are extra: what a package includes is written from its options (packageFacts).
  const texts: [string, LocalizedText][] = [...content.card.features.map((feature, index): [string, LocalizedText] => [`card.features.${String(index)}`, feature]), ["card.cta", content.card.cta]];
  for (const [path, text] of texts) {
    for (const locale of ["en", "ar"] as const) if (!text[locale].trim()) missing.push(`${path}.${locale}`);
  }
  return missing;
}

/**
 * What a save of an active package would take away: missing after, not before. A package
 * published before a requirement existed (a card added later) can still be saved, one part at a time.
 */
export function newlyMissing(before: PackageContent, after: PackageContent): string[] {
  const had = new Set(missingForPublish(before));
  return missingForPublish(after).filter((field) => !had.has(field));
}

/** The pricing section's text, checked as the landing reads it: live once saved, so every string filled. */
export function pricingTextProblems(text: unknown): { text: PricingText; problems: [] } | { text: null; problems: ErrorDetail[] } {
  const result = pricingTextSchema.safeParse(text);
  if (!result.success) {
    return {
      text: null,
      problems: result.error.issues.flatMap((issue) => {
        const base = issue.path.map(String);
        if (issue.code === "unrecognized_keys") return issue.keys.map((name) => ({ field: [...base, name].join("."), rule: "unknownField" }));
        return [{ field: base.join("."), rule: issue.code === "too_big" ? "tooLong" : "invalid" }];
      }),
    };
  }
  const empty = emptyStringPaths(result.data);
  if (empty.length) return { text: null, problems: empty.map((field) => ({ field, rule: "required" })) };
  return { text: result.data, problems: [] };
}

export const missingDetails = (missing: string[]): ErrorDetail[] => missing.map((field) => ({ field, rule: "required" }));

/** Prices in a stable order: by period. */
export function sortPrices<T extends PriceInput>(prices: T[]): T[] {
  const rank = (p: PriceInput) => billingPeriods.indexOf(p.period);
  return [...prices].sort((a, b) => rank(a) - rank(b));
}

/** The periods that differ, as `period: amount` (null: not sold), for the audit record. */
export function changedPrices(before: PriceInput[], after: PriceInput[]): { before: Record<string, number | null>; after: Record<string, number | null> } {
  const cells = (prices: PriceInput[]) => new Map(prices.map((p) => [p.period, p.amount]));
  const a = cells(before);
  const b = cells(after);
  const changed = { before: {} as Record<string, number | null>, after: {} as Record<string, number | null> };
  for (const cell of new Set([...a.keys(), ...b.keys()])) {
    if (a.get(cell) === b.get(cell)) continue;
    changed.before[cell] = a.get(cell) ?? null;
    changed.after[cell] = b.get(cell) ?? null;
  }
  return changed;
}

type Flat = Record<string, string | number | boolean | null>;

/** Nested values as flat audit fields: `name.en`, `limits.users.max`; a list is joined into one value. */
export function flatten(value: Record<string, unknown>, prefix = ""): Flat {
  const result: Flat = {};
  for (const [key, item] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (item !== null && typeof item === "object" && !Array.isArray(item)) Object.assign(result, flatten(item as Record<string, unknown>, path));
    else if (Array.isArray(item)) result[path] = item.join(",");
    else if (item === undefined) result[path] = null;
    else result[path] = item as string | number | boolean | null;
  }
  return result;
}

