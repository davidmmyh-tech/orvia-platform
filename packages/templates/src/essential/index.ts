import type { TemplateDefinition } from "../kit/template.ts";
import { themeChecks } from "../kit/theme.ts";
import { essentialFields, essentialGroups } from "./fields.ts";
import { essentialNotes } from "./notes.ts";
import { ESSENTIAL_KEY, ESSENTIAL_VERSION, type EssentialSettings, essentialSchema } from "./schema.ts";

/** The first template (plan 10, stage 5): a clean storefront that takes its whole look from the merchant's own colours, fonts and logo. */
export const essential: TemplateDefinition<EssentialSettings> = {
  key: ESSENTIAL_KEY,
  version: ESSENTIAL_VERSION,
  name: { en: "Essential", ar: "الأساسي" },
  schema: essentialSchema,
  groups: essentialGroups,
  fields: essentialFields,
  notes: essentialNotes,
  // Version 1 is the first: nothing to bring forward yet.
  migrations: {},
  checks: (settings, facts) => themeChecks(settings.theme, facts),
};
