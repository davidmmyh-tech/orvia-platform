import { z } from "zod";
import { localized } from "../kit/localized.ts";
import { linkSchema, toPage } from "../kit/pages.ts";
import { siteSchema } from "../kit/site-content.ts";
import { themeSchema } from "../kit/theme.ts";

/**
 * "Essential": the settings of the first template, and nobody else's (plan 10, "The template
 * model"). The shape, the bounds and the defaults of every setting; stored settings are checked
 * against it on save. A text left empty falls back to a fact of the store where one fits (the
 * name, what it sells), so the defaults make a complete site with no AI.
 */
export const ESSENTIAL_KEY = "essential";
/** Raise with a migration in `index.ts` whenever stored settings must change shape. */
export const ESSENTIAL_VERSION = 1;

export const BOUNDS = { title: 80, line: 160, text: 600, long: 2000, button: 30, highlights: 6, values: 6 } as const;

/** A workspace file's id, or null for no picture. Never an address. */
const picture = z.uuid().nullable().default(null);
/** A video the team made, by its file's id, or null for none. Never an address. */
const video = z.uuid().nullable().default(null);

const button = (label: { en: string; ar: string }, page: "about" | "contact") =>
  z.object({ label: localized(BOUNDS.button, label), to: linkSchema.default(toPage(page)) }).prefault({});

const point = z.object({ title: localized(BOUNDS.title), text: localized(BOUNDS.line) });
type Point = z.input<typeof point>;

const HIGHLIGHTS: Point[] = [
  { title: { en: "Made with care", ar: "معمول بعناية" }, text: { en: "Every piece is checked before it reaches you.", ar: "بنراجع كل قطعة قبل ما توصلك." } },
  { title: { en: "Here to help", ar: "موجودين عشان نساعدك" }, text: { en: "Write to us and a real person answers.", ar: "ابعت لنا وهيرد عليك شخص حقيقي." } },
  { title: { en: "Clear from the start", ar: "كل حاجة واضحة من الأول" }, text: { en: "What you see is what you get, with no surprises.", ar: "اللي بتشوفه هو اللي هيوصلك، من غير مفاجآت." } },
];

export const essentialSchema = z.object({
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
          button: button({ en: "Get in touch", ar: "كلمنا" }, "contact"),
          picture,
          /** Plays in the picture's place, by itself and muted (the visitor turns on the sound of one that has any); the picture is what shows before it plays. */
          video,
          layout: z.enum(["split", "centered"]).default("split"),
        })
        .prefault({}),
      /** The first of the store's products, when it shows any. The products are the catalog's: only the title is a setting. */
      products: z
        .object({
          show: z.boolean().default(true),
          title: localized(BOUNDS.title, { en: "Our products", ar: "منتجاتنا" }),
        })
        .prefault({}),
      highlights: z
        .object({
          show: z.boolean().default(true),
          title: localized(BOUNDS.title, { en: "Why choose us", ar: "ليه تختارنا" }),
          items: z.array(point).max(BOUNDS.highlights).default(() => z.array(point).parse(HIGHLIGHTS)),
        })
        .prefault({}),
      story: z
        .object({
          show: z.boolean().default(true),
          title: localized(BOUNDS.title, { en: "Our story", ar: "قصتنا" }),
          /** Empty: what the business sells, from the brief. */
          text: localized(BOUNDS.long),
          picture,
          button: button({ en: "More about us", ar: "اعرف أكتر عننا" }, "about"),
        })
        .prefault({}),
      closing: z
        .object({
          show: z.boolean().default(true),
          title: localized(BOUNDS.title, { en: "Have a question?", ar: "عندك سؤال؟" }),
          text: localized(BOUNDS.line, { en: "We are glad to help you choose.", ar: "يسعدنا نساعدك تختار." }),
          button: button({ en: "Contact us", ar: "كلمنا" }, "contact"),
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

export type EssentialSettings = z.infer<typeof essentialSchema>;
