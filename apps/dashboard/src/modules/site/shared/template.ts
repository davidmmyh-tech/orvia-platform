/** The store's template as the site's editors work with it, and the languages' names. */
import {
  isTemplateKey,
  type Language,
  type TemplateDefinition,
  templates,
} from "@orvistra/templates";
import type { StoreSite } from "./site.service";

export type Template = TemplateDefinition<unknown>;

/** The template this app has for the site, or null: a template newer than this page, which then asks to be reloaded. */
export const templateOf = (site: StoreSite): Template | null =>
  isTemplateKey(site.template) && templates[site.template].version === site.version
    ? (templates[site.template] as unknown as Template)
    : null;

export const LANGUAGE_NAME = {
  en: "site.language.en",
  ar: "site.language.ar",
} as const satisfies Record<Language, string>;
