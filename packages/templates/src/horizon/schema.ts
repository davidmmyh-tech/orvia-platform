import { z } from "zod";
import { localized } from "../kit/localized.ts";
import { linkSchema, toPage } from "../kit/pages.ts";
import { siteSchema } from "../kit/site-content.ts";
import { themeSchema } from "../kit/theme.ts";

/**
 * "Horizon": the settings of the template that tells a small collection's story as the page
 * scrolls (docs/features/sites/templates.md, "Horizon"). Its home page opens on a pinned scene of
 * layered pictures, shows the collection in a carousel, draws the route to the
 * buyer and closes on an invitation. A setting that means the same as one of Essential's has its
 * path and its bounds (the opening's title, text and picture, the products' title, the closing,
 * the About page), so what a person wrote is carried over when they change template.
 */
export const HORIZON_KEY = "horizon";
/** Raise with a migration in `index.ts` whenever stored settings must change shape. */
export const HORIZON_VERSION = 1;

export const BOUNDS = { title: 80, line: 160, text: 600, long: 2000, button: 30, tag: 24, mark: 60, figure: 16, steps: 6, values: 6 } as const;

/** A workspace file's id, or null for none. Never an address. */
const picture = z.uuid().nullable().default(null);

const point = z.object({ title: localized(BOUNDS.title), text: localized(BOUNDS.line) });

export const horizonSchema = z.object({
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
          /** The far layer: the whole scene behind the title. Alone, it is the opening's one picture. */
          picture,
          /** The middle layer, see-through around its subject: it climbs from behind the near layer's horizon as the page scrolls. */
          rise: picture,
          /** The near layer, see-through above its ground: it comes up into place under the title, then carries the page on. */
          front: picture,
          /** A short line in the scene's corner: a place, a year, a coordinate. */
          mark: localized(BOUNDS.mark),
          /** Off: the opening is a still picture with its title, and nothing moves with the scroll. */
          move: z.boolean().default(true),
        })
        .prefault({}),
      /** The first of the store's products, when it shows any. The products are the catalog's: only the words around them are settings. */
      products: z
        .object({
          show: z.boolean().default(true),
          title: localized(BOUNDS.title, { en: "The collection", ar: "المجموعة" }),
        })
        .prefault({}),
      route: z
        .object({
          show: z.boolean().default(true),
          title: localized(BOUNDS.title, { en: "From us to you", ar: "من عندنا لحد عندك" }),
          /** A number the brief states, written as it is read ("600 km", "48 h"), with what it counts. Empty: none. */
          figure: z.object({ value: localized(BOUNDS.figure), label: localized(BOUNDS.line) }).prefault({}),
          steps: z.array(point).max(BOUNDS.steps).default([]),
        })
        .prefault({}),
      closing: z
        .object({
          show: z.boolean().default(true),
          title: localized(BOUNDS.title, { en: "Have a question?", ar: "عندك سؤال؟" }),
          text: localized(BOUNDS.line, { en: "We are glad to help you choose.", ar: "يسعدنا نساعدك تختار." }),
          button: z.object({ label: localized(BOUNDS.button, { en: "Contact us", ar: "كلمنا" }), to: linkSchema.default(toPage("contact")) }).prefault({}),
        })
        .prefault({}),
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
      title: localized(BOUNDS.title, { en: "Contact us", ar: "كلمنا" }),
      text: localized(BOUNDS.text, { en: "Write to us on any of these and we will get back to you.", ar: "ابعت لنا على أي طريقة من دول وهنرد عليك." }),
    })
    .prefault({}),
  /** The page for an address the store has no page at. Empty: the platform's own words, in the template's look. */
  notFound: z.object({ title: localized(BOUNDS.title), text: localized(BOUNDS.line) }).prefault({}),
  footer: z.object({ note: localized(BOUNDS.line) }).prefault({}),
});

export type HorizonSettings = z.infer<typeof horizonSchema>;

