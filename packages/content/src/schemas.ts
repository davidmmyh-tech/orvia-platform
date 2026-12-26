import { z } from "zod";
import { billingPeriods, CURRENCY, MAX_PRICE_MINOR } from "./billing.ts";

/**
 * The shape of every CMS entry (the contact and legal pages), as zod schemas. The TypeScript types are inferred
 * from them (types.ts). The API validates every save with them, and the landing build
 * validates what it fetches (docs/features/landing-cms.md).
 *
 * Drafts may hold empty strings; publishing needs every string filled (emptyStringPaths).
 */

const text = (max: number) => z.string().max(max);

/** Both languages of one piece of copy. */
export const localizedTextSchema = (max = 500) => z.strictObject({ en: text(max), ar: text(max) });

/** "#section" (home page anchor), "/page", https:// or mailto: links. Empty only in a draft. */
export const hrefSchema = z
  .string()
  .max(500)
  .regex(/^$|^#[\w-]*$|^\/[\w\-/]*(#[\w-]*)?$|^https:\/\/\S+$|^mailto:\S+$/);

export const linkSchema = z.strictObject({ label: localizedTextSchema(80), href: hrefSchema });

const legalSectionSchema = z.strictObject({
  heading: localizedTextSchema(120),
  paragraphs: z.array(localizedTextSchema(5_000)).max(20),
});

export const legalDocumentSchema = z.strictObject({
  title: localizedTextSchema(120),
  updated: localizedTextSchema(80),
  intro: localizedTextSchema(1_000),
  sections: z.array(legalSectionSchema).max(40),
});

const contactChannelSchema = z.strictObject({ label: localizedTextSchema(80), value: localizedTextSchema(200) });

export const contactPageSchema = z.strictObject({
  title: localizedTextSchema(120),
  subtitle: localizedTextSchema(400),
  channels: z.array(contactChannelSchema).max(10),
  note: localizedTextSchema(400),
});

/** Every entry the CMS edits, by key. */
export const contentSchemas = {
  contact: contactPageSchema,
  "legal.privacy": legalDocumentSchema,
  "legal.terms": legalDocumentSchema,
  "legal.refund": legalDocumentSchema,
} as const;

export type ContentKey = keyof typeof contentSchemas;
export const contentKeys = Object.keys(contentSchemas) as ContentKey[];
export type ContentOf<K extends ContentKey> = z.infer<(typeof contentSchemas)[K]>;
export type ContentByKey = { [K in ContentKey]: ContentOf<K> };

export function isContentKey(value: string): value is ContentKey {
  return Object.hasOwn(contentSchemas, value);
}

/**
 * What the landing fetches: the latest published version of every entry. A key it does not know
 * is dropped, not refused, so an answer cached before an entry was removed still reads.
 */
export const publishedContentSchema = z.object(contentSchemas);

/**
 * Paths of the empty strings in a value (`hero.headline.ar`, `plans.0.id`). Publishing
 * needs none: both languages filled, every link set.
 */
export function emptyStringPaths(value: unknown, path: string[] = []): string[] {
  if (typeof value === "string") return value.trim() === "" ? [path.join(".")] : [];
  if (Array.isArray(value)) return value.flatMap((item, index) => emptyStringPaths(item, [...path, String(index)]));
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) => emptyStringPaths(item, [...path, key]));
  }
  return [];
}

// ---- Billing (docs/features/billing/) ----
// Edited on the admin's packages pages, not in the CMS: prices and the copy around them.

/** A package key (billing/packages-and-prices.md). */
export const packageKeySchema = z.string().regex(/^[a-z0-9-]{1,40}$/);

/** A package's landing card: the copy around its name and prices. Empty strings only in a draft. */
export const packageCardSchema = z.strictObject({
  features: z.array(localizedTextSchema(120)).max(12),
  cta: localizedTextSchema(40),
  highlighted: z.boolean(),
});
export type PackageCard = z.infer<typeof packageCardSchema>;

const periodLabelSchema = z.strictObject({ label: localizedTextSchema(40), suffix: localizedTextSchema(40) });

/** A limit's line on a card: with a number, and with none. */
const limitTextSchema = z.strictObject({ limited: localizedTextSchema(80), unlimited: localizedTextSchema(80) });

/**
 * The words of the lines added 2026-12-24, used where an answer has none yet: an API from before
 * them, or its cached copy (a deploy restarts the landing and the API apart). The migration that
 * added them stores the same words.
 */
export const DEFAULT_CUSTOM_DESIGNS_TEXT = { en: "Free custom designs: {count}", ar: "تصميمات خاصة مجانية: {count}" };
export const DEFAULT_LIMITS_TEXT = {
  users: { limited: { en: "Team members: {count}", ar: "أفراد الفريق: {count}" }, unlimited: { en: "Unlimited team members", ar: "أفراد فريق من غير حد" } },
  workspaces: { limited: { en: "Workspaces: {count}", ar: "مساحات العمل: {count}" }, unlimited: { en: "Unlimited workspaces", ar: "مساحات عمل من غير حد" } },
  credits: { limited: { en: "AI credits each month: {count}", ar: "رصيد الذكاء الاصطناعي كل شهر: {count}" }, unlimited: { en: "Unlimited AI credits", ar: "رصيد ذكاء اصطناعي من غير حد" } },
  rollover: { en: "Unused credits carry over, up to {count}", ar: "الرصيد اللي ما اتصرفش بيتنقل للشهر اللي بعده، لحد {count}" },
};

/** The pricing section's own text. Live once saved, so every string is filled. */
export const pricingTextSchema = z.strictObject({
  title: localizedTextSchema(120),
  subtitle: localizedTextSchema(400),
  badge: localizedTextSchema(40),
  /** What the period switch is called, for screen readers. */
  switchLabels: z.strictObject({ period: localizedTextSchema(40) }),
  /** The period switch (label) and the text after a price (suffix). */
  periods: z.strictObject({ month_1: periodLabelSchema, month_3: periodLabelSchema, month_6: periodLabelSchema, month_12: periodLabelSchema }),
  /** Shown on a longer period's price; `{percent}` and `{amount}` are replaced by the discount. */
  saving: localizedTextSchema(60),
  /** A card's storage line, written from the package's own storage limit; `{size}` is replaced by it, unit included ("5 GB"). */
  storage: z.strictObject({ limited: localizedTextSchema(60), unlimited: localizedTextSchema(60) }),
  /** What a card says it includes, from the package's own facts: the marketing team, the websites it covers (`{count}`), and a store at the merchant's own domain. */
  includes: z.strictObject({
    marketing: localizedTextSchema(80),
    website: localizedTextSchema(80),
    ownDomain: localizedTextSchema(80),
    /** Free custom designs, given once (`{count}`). */
    customDesigns: localizedTextSchema(80).default(DEFAULT_CUSTOM_DESIGNS_TEXT),
  }),
  /** A card's lines for the package's other limits; `{count}` is replaced by the limit, or by the cap for `rollover`. */
  limits: z.strictObject({
    users: limitTextSchema,
    workspaces: limitTextSchema,
    credits: limitTextSchema,
    rollover: localizedTextSchema(80),
  }).default(DEFAULT_LIMITS_TEXT),
});
export type PricingText = z.infer<typeof pricingTextSchema>;

/** A limit: unlimited (an explicit flag, never a magic number) or a maximum. */
export const limitSchema = z.union([
  z.strictObject({ unlimited: z.literal(true) }),
  z.strictObject({ unlimited: z.literal(false), max: z.number().int().min(0) }),
]);
export type Limit = z.infer<typeof limitSchema>;

export const priceSchema = z.strictObject({
  period: z.enum(billingPeriods),
  amount: z.number().int().min(1).max(MAX_PRICE_MINOR),
  currency: z.literal(CURRENCY),
});
export type Price = z.infer<typeof priceSchema>;

/**
 * What can be added to a package on its card, each priced per month (billing/renewing-lines.md).
 * Null: not offered with this package (no price, lines closed, or the package has no bound on it).
 */
const extraSlotsSchema = z.strictObject({ monthlyPrice: z.number().int().min(1), max: z.number().int().min(1) });
export const publicExtrasSchema = z.strictObject({
  workspaces: extraSlotsSchema.nullable(),
  /** Websites of workspaces, beyond what the package covers. */
  websites: extraSlotsSchema.nullable(),
  /** Blocks of `credits` more AI credits a month. */
  aiCredits: z.strictObject({ monthlyPrice: z.number().int().min(1), credits: z.number().int().min(1), max: z.number().int().min(1) }).nullable(),
});
export type PublicExtras = z.infer<typeof publicExtrasSchema>;

/** An active package as the public sees it: its current version. */
export const publicPackageSchema = z.strictObject({
  /** What subscribing names (the dashboard's plan page). */
  id: z.uuid(),
  key: packageKeySchema,
  name: localizedTextSchema(40),
  description: localizedTextSchema(200),
  limits: z.strictObject({ users: limitSchema, workspaces: limitSchema, aiCredits: limitSchema, storageMb: limitSchema }),
  rollover: z.strictObject({ enabled: z.boolean(), cap: z.number().int().nullable() }),
  websitesCovered: z.number().int().min(0),
  includesMarketing: z.boolean(),
  /** Whether a store may open at the merchant's own domain. */
  includesOwnDomain: z.boolean(),
  /** Free custom designs, given once with the first payment. 0: none. */
  customDesigns: z.number().int().min(0).default(0),
  kind: z.enum(["marketing", "website", "bundle", "none"]),
  prices: z.array(priceSchema),
  extras: publicExtrasSchema.default({ workspaces: null, websites: null, aiCredits: null }),
  card: packageCardSchema,
});
export type PublicPackage = z.infer<typeof publicPackageSchema>;

/** What a better deal can have more of (the API's better-deal-rules.ts). */
export const dealFeatures = ["marketing", "websites", "ownDomain", "customDesigns", "users", "workspaces", "aiCredits", "rollover", "storageMb"] as const;

/**
 * Another package that gives at least the same of everything chosen, for less in the same period
 * (docs/features/billing/customize-a-plan.md). Found and priced by the API alone.
 */
export const betterDealSchema = z.strictObject({
  packageId: z.uuid(),
  packageKey: packageKeySchema,
  name: localizedTextSchema(40),
  amount: z.number().int().min(0),
  saving: z.number().int().min(1),
  /** What it has more of; null is unlimited, a switch is 0 or 1. */
  more: z.array(z.strictObject({ feature: z.enum(dealFeatures), has: z.number().int().nullable(), gives: z.number().int().nullable() })),
});
export type BetterDeal = z.infer<typeof betterDealSchema>;

const quotedSlotsSchema = z.strictObject({ count: z.number().int().min(0), amount: z.number().int().min(0) });

/** A package with its extras, priced by the API: the total, with its parts apart. */
export const packageQuoteSchema = z.strictObject({
  packageId: z.uuid(),
  packageKey: packageKeySchema,
  name: localizedTextSchema(40),
  period: z.enum(billingPeriods),
  currency: z.literal(CURRENCY),
  planAmount: z.number().int().min(0),
  workspaces: quotedSlotsSchema,
  websites: quotedSlotsSchema,
  aiCredits: z.strictObject({ blocks: z.number().int().min(0), credits: z.number().int().min(0), amount: z.number().int().min(0) }),
  total: z.number().int().min(0),
  betterDeal: betterDealSchema.nullable(),
});
export type PackageQuote = z.infer<typeof packageQuoteSchema>;

/**
 * What every account starts with for free, before choosing a plan (billing/free-account.md).
 * Numbers only, from the API's settings; the landing writes the words.
 */
export const publicFreeAccountSchema = z.strictObject({
  /** People: the owner alone. */
  users: z.number().int().min(0),
  workspaces: z.number().int().min(0),
  /** AI credits given once, never expiring. 0: none. */
  aiCredits: z.number().int().min(0),
  storageMb: z.number().int().min(0),
});
export type PublicFreeAccount = z.infer<typeof publicFreeAccountSchema>;

/** What GET /v1/packages answers: the section's text, active packages in order, the free account, the VAT note. */
export const publicPackagesSchema = z.strictObject({
  /** Null until staff first save it: the landing then shows no pricing section. */
  text: pricingTextSchema.nullable(),
  packages: z.array(publicPackageSchema),
  /** What every account starts with for free. */
  free: publicFreeAccountSchema,
  /** What prices include ("Prices include VAT"); null until staff write it. */
  vatNote: localizedTextSchema(200).nullable(),
  /** A new subscription can be started now (payments on, new subscriptions open). False, or an API from before it answered this (a deploy restarts the landing and the API apart): the landing's plan buttons are off. */
  subscriptionsOpen: z.boolean().default(false),
});
export type PublicPackages = z.infer<typeof publicPackagesSchema>;
