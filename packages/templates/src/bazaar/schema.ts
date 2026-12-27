import { z } from "zod";
import { localized } from "../kit/localized.ts";
import { linkSchema, toPage } from "../kit/pages.ts";
import { siteSchema } from "../kit/site-content.ts";
import { themeSchema } from "../kit/theme.ts";

/**
 * "Bazaar": the settings of the template for a store of many different products, and nobody
 * else's (docs/features/sites/templates.md). Its home page is mostly the catalog's own (its
 * categories, its offers, its products), so the settings are few and the defaults make a complete
 * site with no AI.
 */
export const BAZAAR_KEY = "bazaar";
/** Raise with a migration in `index.ts` whenever stored settings must change shape. */
export const BAZAAR_VERSION = 1;

export const BOUNDS = { title: 80, line: 160, text: 600, long: 2000, button: 30, reasons: 4, values: 6 } as const;

/** A workspace file's id, or null for no picture. Never an address. */
const picture = z.uuid().nullable().default(null);
const point = z.object({ title: localized(BOUNDS.title), text: localized(BOUNDS.line) });
type Point = z.input<typeof point>;

const REASONS: Point[] = [
  { title: { en: "Everything in one place", ar: "كل حاجة في مكان واحد" }, text: { en: "One cart for all you need, from every section.", ar: "سلة واحدة لكل اللي محتاجه من كل الأقسام." } },
  { title: { en: "Here to help", ar: "موجودين عشان نساعدك" }, text: { en: "Write to us and a real person answers.", ar: "ابعت لنا وهيرد عليك شخص حقيقي." } },
  { title: { en: "Clear prices", ar: "أسعار واضحة" }, text: { en: "The price you see is the price you pay for it.", ar: "السعر اللي بتشوفه هو اللي هتدفعه فيه." } },
];

const shown = z.boolean().default(true);

export const bazaarSchema = z.object({
  /** What every store's site has, whatever its template: kept with the store, not with these settings. */
  site: siteSchema,
  theme: themeSchema,
  header: z.object({ showName: z.boolean().default(true) }).prefault({}),
  home: z
    .object({
      hero: z
        .object({
          /** Empty: the store's name. */
          title: localized(BOUNDS.title),
          /** Empty: what the business sells, from the brief. */
          text: localized(BOUNDS.text),
          /** Leads to all the products. */
          button: localized(BOUNDS.button, { en: "Start shopping", ar: "ابدأ التسوق" }),
          /** None: the first products of three categories stand in its place. */
          picture,
        })
        .prefault({}),
      /** The first categories, each a doorway with a product of its own in it. The names and pictures are the catalog's. */
      categories: z.object({ show: shown, title: localized(BOUNDS.title, { en: "Shop by section", ar: "اتسوق بالقسم" }) }).prefault({}),
      /** What is on sale, there while the store has an offer. */
      offers: z.object({ show: shown, title: localized(BOUNDS.title, { en: "On offer now", ar: "عروض دلوقتي" }) }).prefault({}),
      /** A wide panel among the shelves, there once its title is written. */
      banner: z
        .object({
          show: shown,
          title: localized(BOUNDS.title),
          text: localized(BOUNDS.line),
          button: z.object({ label: localized(BOUNDS.button, { en: "Know more", ar: "اعرف أكتر" }), to: linkSchema.default(toPage("about")) }).prefault({}),
          picture,
        })
        .prefault({}),
      /** A row of products for each of the first categories. */
      shelves: z.object({ show: shown }).prefault({}),
      /** The first of the whole store's products, at the end. */
      products: z.object({ show: shown, title: localized(BOUNDS.title, { en: "From across the store", ar: "من كل أقسام المتجر" }) }).prefault({}),
      reasons: z.object({ show: shown, items: z.array(point).max(BOUNDS.reasons).default(() => z.array(point).parse(REASONS)) }).prefault({}),
    })
    .prefault({}),
  about: z
    .object({
      title: localized(BOUNDS.title, { en: "About us", ar: "إحنا مين" }),
      /** Empty: what the business sells, from the brief. */
      text: localized(BOUNDS.long),
      picture,
      values: z.array(point).max(BOUNDS.values).default([]),
    })
    .prefault({}),
  contact: z
    .object({
      title: localized(BOUNDS.title, { en: "How can we help?", ar: "نقدر نساعدك إزاي؟" }),
      text: localized(BOUNDS.text, { en: "Write to us on any of these and we will get back to you.", ar: "ابعت لنا على أي طريقة من دول وهنرد عليك." }),
    })
    .prefault({}),
  /** The page for an address the store has no page at. Empty: the platform's own words, in the template's look. */
  notFound: z.object({ title: localized(BOUNDS.title), text: localized(BOUNDS.line) }).prefault({}),
  footer: z.object({ note: localized(BOUNDS.line) }).prefault({}),
});

export type BazaarSettings = z.infer<typeof bazaarSchema>;
