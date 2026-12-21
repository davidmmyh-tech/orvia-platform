import type { TemplateDefinition } from "../kit/template.ts";
import { resolveTheme, themeChecks } from "../kit/theme.ts";
import { SHELF_PAGE_CSS, SHELF_PAGE_INSTRUCTIONS, shelfSections } from "./custom-page.ts";
import { shelfFields, shelfGroups } from "./fields.ts";
import { shelfNotes } from "./notes.ts";
import { SHELF_KEY, SHELF_VERSION, shelfSchema, type ShelfSettings } from "./schema.ts";

/** The second template (plan 10, stage 24): products first, for a shop that wants to sell and has little to say. */
export const shelf: TemplateDefinition<ShelfSettings> = {
  key: SHELF_KEY,
  version: SHELF_VERSION,
  name: { en: "Shelf", ar: "الرف" },
  summary: { en: "Products first: one line, then what you sell. Few words and few settings.", ar: "المنتجات الأول: سطر واحد، وبعده اللي بتبيعه. كلام قليل وإعدادات قليلة." },
  schema: shelfSchema,
  groups: shelfGroups,
  fields: shelfFields,
  notes: shelfNotes,
  customPage: { css: SHELF_PAGE_CSS, sections: shelfSections, instructions: SHELF_PAGE_INSTRUCTIONS },
  theme: (settings, facts) => resolveTheme(settings.theme, facts),
  // Version 1 is the first: nothing to bring forward yet.
  migrations: {},
  checks: (settings, facts) => themeChecks(settings.theme, facts),
};
