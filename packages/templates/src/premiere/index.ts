import type { TemplateDefinition } from "../kit/template.ts";
import { ALL_USES } from "../kit/uses.ts";
import { litNightColors } from "../kit/night.ts";
import { resolveTheme, themeChecks } from "../kit/theme.ts";
import { PREMIERE_PAGE_CSS, PREMIERE_PAGE_INSTRUCTIONS, premiereSections } from "./custom-page.ts";
import { premiereDemo } from "./demo.ts";
import { premiereFields, premiereGroups } from "./fields.ts";
import { premiereNotes } from "./notes.ts";
import { PREMIERE_KEY, PREMIERE_VERSION, premiereSchema, type PremiereSettings } from "./schema.ts";

/** A store that sells one product, opened by a film of it (decided 2026-12-26): the film fills the screen, the scroll plays it, and the same page buys the product. */
export const premiere: TemplateDefinition<PremiereSettings> = {
  key: PREMIERE_KEY,
  version: PREMIERE_VERSION,
  name: { en: "Premiere", ar: "العرض الأول" },
  summary: { en: "One product in a film that fills the screen and moves as shoppers scroll. They buy it on the same page.", ar: "منتج واحد في فيلم بيملا الشاشة وبيتحرك مع نزول اللي بيشتري في الصفحة، ويشتريه من نفس المكان." },
  productTypes: [
    { en: "A product launch", ar: "منتج جديد بيتطلق" },
    { en: "A gadget or a watch", ar: "جهاز أو ساعة" },
    { en: "A crafted piece with a detail to show", ar: "قطعة متشطّبة بإيد وفيها تفصيلة تتشاف" },
    { en: "A perfume or a gift", ar: "عطر أو هدية" },
  ],
  uses: { ...ALL_USES, products: "one", categories: false, search: false, filters: false },
  forDesigner:
    "Premiere's pages are on a night background (a very dark shade of the main colour) with light text, unless a background is set. Its home page is the store's one product. It opens on a film of the product that fills the whole screen and moves as the visitor scrolls: first a large title and one sentence over it, then up to four short texts one at a time beside the product, then its name, its price and a buy button. With no film a picture fills the screen in its place. Under it: the product's pictures, one large and the others in a strip as a film's frames, beside its price, choices and the button that adds it to the cart; up to six details set as a film's end credits, each a short title on one side of a centre line and its sentence on the other; how it is made, a large square picture that fades into the page beside a text; and questions with their answers, opened one at a time. Its About page has a wide picture with the title over it and the text under it in large type.",
  look:
    "Premiere is a film in a dark cinema: the product alone in the dark, lit from its edges, the type large and the words few, wide pictures that fade into the dark page, and facts set like end credits around a centre line. Pictures in this look show the product alone and whole on a dark, quiet surface, one soft key light and a light on its edges from behind, a deep background out of focus that falls to near-black at the edges, and calm empty space on both sides of it.",
  schema: premiereSchema,
  groups: premiereGroups,
  fields: premiereFields,
  notes: premiereNotes,
  customPage: { css: PREMIERE_PAGE_CSS, sections: premiereSections, instructions: PREMIERE_PAGE_INSTRUCTIONS },
  demo: premiereDemo,
  theme: (settings, facts) => resolveTheme(litNightColors(settings.theme, facts), facts),
  // Version 1 is the first: nothing to bring forward yet.
  migrations: {},
  checks: (settings, facts) => themeChecks(litNightColors(settings.theme, facts), facts),
};
