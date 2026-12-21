import type { TemplateDefinition } from "../kit/template.ts";
import { resolveTheme, themeChecks } from "../kit/theme.ts";
import { ESSENTIAL_PAGE_CSS } from "./custom-page.ts";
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
  schema: essentialSchema,
  groups: essentialGroups,
  fields: essentialFields,
  notes: essentialNotes,
  customPage: { css: ESSENTIAL_PAGE_CSS, sections: essentialSections, instructions: ESSENTIAL_PAGE_INSTRUCTIONS },
  theme: (settings, facts) => resolveTheme(settings.theme, facts),
  // Version 1 is the first: nothing to bring forward yet.
  migrations: {},
  checks: (settings, facts) => themeChecks(settings.theme, facts),
};
