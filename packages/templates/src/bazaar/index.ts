import type { TemplateDefinition } from "../kit/template.ts";
import { ALL_USES } from "../kit/uses.ts";
import { resolveTheme, themeChecks } from "../kit/theme.ts";
import { BAZAAR_PAGE_CSS, BAZAAR_PAGE_INSTRUCTIONS, bazaarSections } from "./custom-page.ts";
import { bazaarDemo } from "./demo.ts";
import { bazaarFields, bazaarGroups } from "./fields.ts";
import { bazaarNotes } from "./notes.ts";
import { BAZAAR_KEY, BAZAAR_VERSION, bazaarSchema, type BazaarSettings } from "./schema.ts";

/** A store with many different products (decided 2026-12-26): its home page is a shop floor, a shelf for each category, with the search always at hand. */
export const bazaar: TemplateDefinition<BazaarSettings> = {
  key: BAZAAR_KEY,
  version: BAZAAR_VERSION,
  name: { en: "Bazaar", ar: "البازار" },
  summary: { en: "For a store packed with different products: sections, offers and shelves on one busy page, with the search always at hand.", ar: "لمتجر مليان منتجات مختلفة: أقسام وعروض ورفوف في صفحة واحدة، والبحث دايمًا قدام اللي بيشتري." },
  productTypes: [
    { en: "Many kinds of products in one store", ar: "أنواع كتير من المنتجات في متجر واحد" },
    { en: "Home, kitchen and electronics", ar: "بيت ومطبخ وإلكترونيات" },
    { en: "A supermarket or a pharmacy", ar: "سوبر ماركت أو صيدلية" },
    { en: "Toys, beauty and gifts", ar: "لعب وتجميل وهدايا" },
  ],
  uses: { ...ALL_USES, shelves: true },
  forDesigner:
    "Every page has a header on the main colour with a wide search box, and under it a line of links to the store's categories. The home page has, in order: an opening on the main colour with a large title, one sentence, a button to all the products and a picture in a wide arch (with no picture, products of three categories stand in three arches); beside it one product on sale; the first categories as doors, each an arch with a product's picture; the products on sale under a striped awning; a row of products for each of the first categories, with one wide banner among them (a title, a line, a button and a picture); products from the whole store; and two to four short reasons to buy, in a row. The products, their prices and the categories come from the store's catalog. Each part after the opening can be switched off. The About page has a title, a text, a picture in an arch and a list of values.",
  look:
    "Bazaar is a busy, orderly shop floor: many products close together on a tinted floor, white counters, solid blocks of the main colour, arches and a striped awning, bold short titles. Pictures in this look show whole products from the front, upright and evenly lit on one plain light surface, with a soft shadow under them and nothing cut by the edge; a scene has several products standing side by side.",
  schema: bazaarSchema,
  groups: bazaarGroups,
  fields: bazaarFields,
  notes: bazaarNotes,
  customPage: { css: BAZAAR_PAGE_CSS, sections: bazaarSections, instructions: BAZAAR_PAGE_INSTRUCTIONS },
  demo: bazaarDemo,
  theme: (settings, facts) => resolveTheme(settings.theme, facts),
  // Version 1 is the first: nothing to bring forward yet.
  migrations: {},
  checks: (settings, facts) => themeChecks(settings.theme, facts),
};
