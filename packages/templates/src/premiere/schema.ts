import { z } from "zod";
import { localized } from "../kit/localized.ts";
import { siteSchema } from "../kit/site-content.ts";
import { themeSchema } from "../kit/theme.ts";

/**
 * "Premiere": the settings of the template told by a film (docs/features/sites/templates.md). The
 * store sells one thing, and its home page opens on a film of it that fills the screen and is
 * played by the scroll. A setting that means the same as one of Showcase's or Essential's has its
 * path and its bounds, so what a person wrote is carried over when they change template.
 */
export const PREMIERE_KEY = "premiere";
/** Raise with a migration in `index.ts` whenever stored settings must change shape. */
export const PREMIERE_VERSION = 1;

/** `beats`: the texts told over the film, one at a time. */
export const BOUNDS = { title: 80, line: 160, text: 600, long: 2000, beats: 4, details: 6, questions: 8 } as const;

/** A workspace file's id, or null for none. Never an address. */
const file = z.uuid().nullable().default(null);

const point = z.object({ title: localized(BOUNDS.title), text: localized(BOUNDS.line) });
const question = z.object({ question: localized(BOUNDS.title), answer: localized(BOUNDS.text) });

export const premiereSchema = z.object({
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
          /** Fills the screen while there is no film. Empty: the product's first picture. */
          picture: file,
        })
        .prefault({}),
      film: z
        .object({
          /** The film for a wide screen. Empty: the phone's one. */
          video: file,
          /** The film for a phone held upright. Empty: the wide one. */
          phone: file,
          /** What is told over the film, one after the other as the page scrolls. */
          beats: z.array(point).max(BOUNDS.beats).default([]),
        })
        .prefault({}),
      /** The title over what buys the product. */
      buy: z.object({ title: localized(BOUNDS.title, { en: "Make it yours", ar: "خليه بتاعك" }) }).prefault({}),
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

export type PremiereSettings = z.infer<typeof premiereSchema>;
