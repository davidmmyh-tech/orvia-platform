import type { TemplateDefinition } from "../kit/template.ts";
import { ALL_USES } from "../kit/uses.ts";
import { resolveTheme, themeChecks } from "../kit/theme.ts";
import { SHOWCASE_PAGE_CSS, SHOWCASE_PAGE_INSTRUCTIONS, showcaseSections } from "./custom-page.ts";
import { showcaseDemo } from "./demo.ts";
import { showcaseFields, showcaseGroups } from "./fields.ts";
import { showcaseNotes } from "./notes.ts";
import { SHOWCASE_KEY, SHOWCASE_VERSION, showcaseSchema, type ShowcaseSettings } from "./schema.ts";

/** A store that sells one product (decided 2026-12-22): the home page is that product, on a stage with its 3D model, and buys it. */
export const showcase: TemplateDefinition<ShowcaseSettings> = {
  key: SHOWCASE_KEY,
  version: SHOWCASE_VERSION,
  name: { en: "Showcase", ar: "الفاترينة" },
  summary: { en: "One product on stage: shoppers turn it in 3D, read what makes it special, and buy it on the same page.", ar: "منتج واحد في الواجهة: اللي بيشتري يلفّه ثلاثي الأبعاد، ويقرا اللي يميّزه، ويشتريه من نفس الصفحة." },
  productTypes: [
    { en: "One handmade piece", ar: "قطعة واحدة معمولة بالإيد" },
    { en: "A gadget or a tool", ar: "جهاز أو أداة" },
    { en: "A design object", ar: "قطعة ديكور أو تصميم" },
    { en: "A product launch", ar: "منتج جديد بيتطلق" },
  ],
  uses: { ...ALL_USES, products: "one", categories: false, search: false, filters: false },
  forDesigner:
    "Showcase's home page is the store's one product. In order: a large title and one or two sentences beside the product on a stage (its 3D model, turned by the shopper, over a square picture), with a buy button and the price; up to four numbered details; how it is made, a square picture beside a text; the product's pictures beside its price, choices and the button that adds it to the cart; and questions with their answers, opened one at a time. Its About page has a title, a text and a wide picture.",
  look:
    "Showcase puts one product on a stage: the product is the hero, the type is large, the words few and calm, the space generous, with hairlines in place of boxes. Pictures in this look show the product alone and whole, centred on a plain quiet ground in clean studio light, with soft shadows and nothing else in the frame that draws the eye.",
  schema: showcaseSchema,
  groups: showcaseGroups,
  fields: showcaseFields,
  notes: showcaseNotes,
  customPage: { css: SHOWCASE_PAGE_CSS, sections: showcaseSections, instructions: SHOWCASE_PAGE_INSTRUCTIONS },
  demo: showcaseDemo,
  theme: (settings, facts) => resolveTheme(settings.theme, facts),
  // Version 1 is the first: nothing to bring forward yet.
  migrations: {},
  checks: (settings, facts) => themeChecks(settings.theme, facts),
};
