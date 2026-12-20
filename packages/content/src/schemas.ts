import { z } from "zod";
import { billingPeriods, MAX_PRICE_MINOR, priceRegions } from "./billing.ts";

/**
 * The shape of every landing entry, as zod schemas. The TypeScript types are inferred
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

/** The four roles a workspace hires, and the Analyst: not a role, shown as asking your team in the chat. */
export const agentRefSchema = z.enum(["strategist", "copywriter", "social", "designer", "analyst"]);
export const taskToneSchema = z.enum(["done", "working", "queued"]);

const roomTaskSchema = z.strictObject({
  agent: agentRefSchema,
  task: localizedTextSchema(120),
  status: localizedTextSchema(60),
  tone: taskToneSchema,
});

const teamRoomSchema = z.strictObject({
  title: localizedTextSchema(80),
  live: localizedTextSchema(40),
  tasks: z.array(roomTaskSchema).max(6),
  approval: z.strictObject({
    from: localizedTextSchema(80),
    draft: localizedTextSchema(300),
    approve: localizedTextSchema(40),
    requestChanges: localizedTextSchema(40),
  }),
});

const stepSchema = z.strictObject({ title: localizedTextSchema(80), body: localizedTextSchema(400) });

const agentSchema = z.strictObject({
  id: agentRefSchema,
  name: localizedTextSchema(60),
  summary: localizedTextSchema(300),
});

export const landingContentSchema = z.strictObject({
  siteName: localizedTextSchema(40),
  nav: z.array(linkSchema).max(8),
  cta: localizedTextSchema(40),
  /** The header's link to the dashboard's sign-in. Defaults for content saved before it existed. */
  signIn: localizedTextSchema(40).default({ en: "Sign in", ar: "تسجيل الدخول" }),
  languageSwitch: localizedTextSchema(20),
  themeSwitch: z.strictObject({ toDark: localizedTextSchema(60), toLight: localizedTextSchema(60) }),
  hero: z.strictObject({
    eyebrow: localizedTextSchema(80),
    headline: localizedTextSchema(120),
    subheadline: localizedTextSchema(400),
    primaryCta: linkSchema,
    secondaryCta: linkSchema,
    room: teamRoomSchema,
  }),
  how: z.strictObject({ title: localizedTextSchema(120), steps: z.array(stepSchema).max(8) }),
  team: z.strictObject({
    title: localizedTextSchema(120),
    subtitle: localizedTextSchema(400),
    agents: z.array(agentSchema).max(5),
  }),
  closing: z.strictObject({ title: localizedTextSchema(120), subtitle: localizedTextSchema(400), cta: linkSchema }),
  footer: z.strictObject({ copyright: localizedTextSchema(120), links: z.array(linkSchema).max(10) }),
});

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
  landing: landingContentSchema,
  contact: contactPageSchema,
  "legal.privacy": legalDocumentSchema,
  "legal.terms": legalDocumentSchema,
} as const;

export type ContentKey = keyof typeof contentSchemas;
export const contentKeys = Object.keys(contentSchemas) as ContentKey[];
export type ContentOf<K extends ContentKey> = z.infer<(typeof contentSchemas)[K]>;
export type ContentByKey = { [K in ContentKey]: ContentOf<K> };

export function isContentKey(value: string): value is ContentKey {
  return Object.hasOwn(contentSchemas, value);
}

/** What the landing build fetches: the latest published version of every entry. */
export const publishedContentSchema = z.strictObject(contentSchemas);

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

/** The pricing section's own text. Live once saved, so every string is filled. */
export const pricingTextSchema = z.strictObject({
  title: localizedTextSchema(120),
  subtitle: localizedTextSchema(400),
  badge: localizedTextSchema(40),
  /** What the two switches are called, for screen readers. */
  switchLabels: z.strictObject({ region: localizedTextSchema(40), period: localizedTextSchema(40) }),
  /** The region switch. */
  regions: z.strictObject({ egypt: localizedTextSchema(40), global: localizedTextSchema(40) }),
  /** The period switch (label) and the text after a price (suffix). */
  periods: z.strictObject({ month_1: periodLabelSchema, month_3: periodLabelSchema, month_6: periodLabelSchema, month_12: periodLabelSchema }),
  /** Shown on a longer period's price; `{percent}` and `{amount}` are replaced by the discount. */
  saving: localizedTextSchema(60),
  /** A card's storage line, written from the package's own storage limit; `{mb}` is replaced by it. */
  storage: z.strictObject({ limited: localizedTextSchema(60), unlimited: localizedTextSchema(60) }),
  /** What a card says it includes, from the package's own facts: the marketing team, and the websites it covers (`{count}`). */
  includes: z.strictObject({ marketing: localizedTextSchema(80), website: localizedTextSchema(80) }),
});
export type PricingText = z.infer<typeof pricingTextSchema>;

/** A limit: unlimited (an explicit flag, never a magic number) or a maximum. */
export const limitSchema = z.union([
  z.strictObject({ unlimited: z.literal(true) }),
  z.strictObject({ unlimited: z.literal(false), max: z.number().int().min(0) }),
]);
export type Limit = z.infer<typeof limitSchema>;

export const priceSchema = z.strictObject({
  region: z.enum(priceRegions),
  period: z.enum(billingPeriods),
  amount: z.number().int().min(1).max(MAX_PRICE_MINOR),
  currency: z.enum(["EGP", "USD"]),
});
export type Price = z.infer<typeof priceSchema>;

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
  kind: z.enum(["marketing", "website", "bundle", "none"]),
  prices: z.array(priceSchema),
  card: packageCardSchema,
});
export type PublicPackage = z.infer<typeof publicPackageSchema>;

/**
 * The free trial's landing card (billing/trial-and-limits.md), edited with the trial setting.
 * `headline` holds `{days}`, replaced by the trial's length; days and limits are never typed here.
 */
export const trialCardSchema = z.strictObject({
  name: localizedTextSchema(40),
  description: localizedTextSchema(200),
  headline: localizedTextSchema(60),
  features: z.array(localizedTextSchema(120)).max(12),
  cta: localizedTextSchema(40),
});
export type TrialCard = z.infer<typeof trialCardSchema>;

/** The trial as the landing shows it: only while the trial is on and its card is shown. */
export const publicTrialSchema = z.strictObject({
  days: z.number().int().min(1),
  limits: z.strictObject({ users: limitSchema, workspaces: limitSchema, aiCredits: limitSchema, storageMb: limitSchema }),
  card: trialCardSchema,
});
export type PublicTrial = z.infer<typeof publicTrialSchema>;

/** What GET /v1/packages answers: the section's text, active packages in order, each region's VAT note. */
export const publicPackagesSchema = z.strictObject({
  /** Null until staff first save it: the landing then shows no pricing section. */
  text: pricingTextSchema.nullable(),
  packages: z.array(publicPackageSchema),
  /** The free trial's card; null when the trial is off or hidden. Defaults to null for an older API. */
  trial: publicTrialSchema.nullable().default(null),
  vatNotes: z.strictObject({ egypt: localizedTextSchema(200).nullable(), global: localizedTextSchema(200).nullable() }),
});
export type PublicPackages = z.infer<typeof publicPackagesSchema>;
