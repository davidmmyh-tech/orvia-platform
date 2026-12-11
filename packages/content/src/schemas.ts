import { z } from "zod";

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

export const agentRefSchema = z.enum(["strategist", "copywriter", "designer", "web-builder", "social", "analyst"]);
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
    agents: z.array(agentSchema).max(6),
  }),
  closing: z.strictObject({ title: localizedTextSchema(120), subtitle: localizedTextSchema(400), cta: linkSchema }),
  footer: z.strictObject({ copyright: localizedTextSchema(120), links: z.array(linkSchema).max(10) }),
});

export const pricingPlanSchema = z.strictObject({
  id: z.string().regex(/^$|^[a-z0-9-]{1,40}$/),
  name: localizedTextSchema(40),
  price: z.number().int().min(0).max(1_000_000),
  currency: z.literal("USD"),
  period: localizedTextSchema(40),
  description: localizedTextSchema(200),
  features: z.array(localizedTextSchema(120)).max(12),
  cta: localizedTextSchema(40),
  highlighted: z.boolean().optional(),
});

export const pricingSchema = z.strictObject({
  title: localizedTextSchema(120),
  subtitle: localizedTextSchema(400),
  badge: localizedTextSchema(40),
  plans: z.array(pricingPlanSchema).max(6),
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
  pricing: pricingSchema,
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
