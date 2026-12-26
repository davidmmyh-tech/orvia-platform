import type { TemplateDefinition } from "../kit/template.ts";
import { ALL_USES } from "../kit/uses.ts";
import { resolveTheme, themeChecks } from "../kit/theme.ts";
import { ESSENTIAL_PAGE_CSS } from "./custom-page.ts";
import { essentialDemo } from "./demo.ts";
import { ESSENTIAL_PAGE_INSTRUCTIONS, essentialSections } from "./custom-sections.ts";
import { essentialFields, essentialGroups } from "./fields.ts";
import { essentialNotes } from "./notes.ts";
import { ESSENTIAL_KEY, ESSENTIAL_VERSION, type EssentialSettings, essentialSchema } from "./schema.ts";

/** The first template (plan 10, stage 5): a clean storefront that takes its whole look from the merchant's own colours, fonts and logo. */
export const essential: TemplateDefinition<EssentialSettings> = {
  key: ESSENTIAL_KEY,
  version: ESSENTIAL_VERSION,
  name: { en: "Essential", ar: "الأساسي" },
  summary: { en: "A full home page: an opening, your products, your story and why people buy from you.", ar: "صفحة رئيسية كاملة: بداية، ومنتجاتك، وقصتك، وليه الناس بتشتري منك." },
  productTypes: [
    { en: "Home goods and decor", ar: "حاجات البيت والديكور" },
    { en: "Handmade and crafts", ar: "شغل يدوي" },
    { en: "Clothes and accessories", ar: "هدوم وإكسسوارات" },
    { en: "Beauty and care", ar: "منتجات العناية والجمال" },
  ],
  uses: ALL_USES,
  forDesigner:
    "Essential's home page has, in order: an opening with a headline, a line, a button and a picture beside or above them (a short video plays in the picture's place, muted and again and again, when the merchant chose one); the first of the store's products; highlights, each a short title and a sentence; a short story with a picture and a button; and a closing invitation with a button. Each section after the opening can be switched off. Its About page has a title, a text and a picture.",
  look:
    "Essential is calm and roomy: few elements, clear type and a lot of empty space, in the store's own colours. Pictures in this look are quiet and natural: one clear subject in an uncluttered, everyday setting, in soft even daylight, with room left around the subject and nothing competing with it.",
  schema: essentialSchema,
  groups: essentialGroups,
  fields: essentialFields,
  notes: essentialNotes,
  customPage: { css: ESSENTIAL_PAGE_CSS, sections: essentialSections, instructions: ESSENTIAL_PAGE_INSTRUCTIONS },
  demo: essentialDemo,
  theme: (settings, facts) => resolveTheme(settings.theme, facts),
  // Version 1 is the first: nothing to bring forward yet.
  migrations: {},
  checks: (settings, facts) => themeChecks(settings.theme, facts),
};
