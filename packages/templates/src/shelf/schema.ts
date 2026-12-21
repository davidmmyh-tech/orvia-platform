import { z } from "zod";
import { localized } from "../kit/localized.ts";
import { siteSchema } from "../kit/site-content.ts";
import { themeSchema } from "../kit/theme.ts";

/**
 * "Shelf": the settings of the products-first template (docs/features/sites/templates.md). Few on
 * purpose: the products are the page. A setting that means the same as one of Essential's has its
 * path and its bounds, so what a person wrote is carried over when they change template.
 */
export const SHELF_KEY = "shelf";
/** Raise with a migration in `index.ts` whenever stored settings must change shape. */
export const SHELF_VERSION = 1;

export const BOUNDS = { title: 80, line: 160, text: 600, long: 2000 } as const;

/** A workspace file's id, or null for no picture. Never an address. */
const picture = z.uuid().nullable().default(null);

export const shelfSchema = z.object({
  /** What every store's site has, whatever its template: kept with the store, not with these settings. */
  site: siteSchema,
  theme: themeSchema,
  header: z.object({ showName: z.boolean().default(true) }).prefault({}),
  home: z
    .object({
      /** The line above the products. Empty: the store's name, and what the business sells. */
      hero: z.object({ title: localized(BOUNDS.title), text: localized(BOUNDS.text), picture }).prefault({}),
    })
    .prefault({}),
  /** How big a product is in every list of them. */
  cards: z.object({ size: z.enum(["large", "small"]).default("large") }).prefault({}),
  about: z.object({ title: localized(BOUNDS.title, { en: "About us", ar: "إحنا مين" }), text: localized(BOUNDS.long), picture }).prefault({}),
  contact: z
    .object({
      title: localized(BOUNDS.title, { en: "Contact us", ar: "كلمنا" }),
      text: localized(BOUNDS.text, { en: "Write to us on any of these and we will get back to you.", ar: "ابعت لنا على أي طريقة من دول وهنرد عليك." }),
    })
    .prefault({}),
  footer: z.object({ note: localized(BOUNDS.line) }).prefault({}),
});

export type ShelfSettings = z.infer<typeof shelfSchema>;
