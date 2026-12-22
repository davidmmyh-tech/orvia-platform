import { z } from "zod";
import { localized } from "../kit/localized.ts";
import { siteSchema } from "../kit/site-content.ts";
import { themeSchema } from "../kit/theme.ts";

/**
 * "Showcase": the settings of the one-product template (docs/features/sites/templates.md). The
 * store sells one thing, and its home page is that thing: a stage with its 3D model, a few details,
 * how it is made, and what buys it. A setting that means the same as one of Essential's has its
 * path and its bounds, so what a person wrote is carried over when they change template.
 */
export const SHOWCASE_KEY = "showcase";
/** Raise with a migration in `index.ts` whenever stored settings must change shape. */
export const SHOWCASE_VERSION = 1;

/** `details`: Essential's highlights' own bound, as the two share the setting. */
export const BOUNDS = { title: 80, line: 160, text: 600, long: 2000, details: 6, questions: 8 } as const;

/** A workspace file's id, or null for none. Never an address. */
const file = z.uuid().nullable().default(null);

const point = z.object({ title: localized(BOUNDS.title), text: localized(BOUNDS.line) });
const question = z.object({ question: localized(BOUNDS.title), answer: localized(BOUNDS.text) });

export const showcaseSchema = z.object({
  /** What every store's site has, whatever its template: kept with the store, not with these settings. */
  site: siteSchema,
  theme: themeSchema,
  header: z.object({ showName: z.boolean().default(true) }).prefault({}),
  home: z
    .object({
      hero: z
        .object({
          /** Empty: the product's name, else the store's. */
          title: localized(BOUNDS.title),
          /** Empty: what the business sells, from the brief. */
          text: localized(BOUNDS.text),
          /** The product as a picture: shown until its model loads, and in its place where there is none. Empty: the product's first picture. */
          picture: file,
          /** The product as a 3D model the team made: turned by the shopper on the home page and on the product's page. */
          model: file,
          /** The model turns a little as the page passes it, besides turning by itself until touched. */
          turn: z.boolean().default(true),
        })
        .prefault({}),
      /** A few facts about the product, each a title and a line. Named as Essential's highlights, so they are carried over. */
      highlights: z
        .object({
          show: z.boolean().default(true),
          title: localized(BOUNDS.title, { en: "Up close", ar: "من قريب" }),
          items: z.array(point).max(BOUNDS.details).default([]),
        })
        .prefault({}),
      story: z
        .object({
          show: z.boolean().default(true),
          title: localized(BOUNDS.title, { en: "How it is made", ar: "بيتعمل إزاي" }),
          /** Empty: what the business sells, from the brief. */
          text: localized(BOUNDS.long),
          picture: file,
        })
        .prefault({}),
      /** The title over what buys the product. */
      buy: z.object({ title: localized(BOUNDS.title, { en: "Make it yours", ar: "خليه بتاعك" }) }).prefault({}),
      questions: z
        .object({
          show: z.boolean().default(true),
          title: localized(BOUNDS.title, { en: "Questions", ar: "أسئلة" }),
          items: z.array(question).max(BOUNDS.questions).default([]),
        })
        .prefault({}),
    })
    .prefault({}),
  about: z.object({ title: localized(BOUNDS.title, { en: "About us", ar: "إحنا مين" }), text: localized(BOUNDS.long), picture: file }).prefault({}),
  contact: z
    .object({
      title: localized(BOUNDS.title, { en: "Contact us", ar: "كلمنا" }),
      text: localized(BOUNDS.text, { en: "Write to us on any of these and we will get back to you.", ar: "ابعت لنا على أي طريقة من دول وهنرد عليك." }),
    })
    .prefault({}),
  footer: z.object({ note: localized(BOUNDS.line) }).prefault({}),
  notFound: z.object({ title: localized(BOUNDS.title), text: localized(BOUNDS.line) }).prefault({}),
});

export type ShowcaseSettings = z.infer<typeof showcaseSchema>;
