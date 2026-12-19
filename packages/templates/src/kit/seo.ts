import { valueAt } from "./changes.ts";
import type { Field } from "./fields.ts";
import { type Language, type Localized, textIn } from "./localized.ts";
import type { PageKey } from "./pages.ts";

/**
 * What a page says of itself to a search engine (plan 10 shared rules, section 8). The platform
 * builds every tag; a template only marks which of its settings are a page's title and
 * description (`Field.seo`), and these find them.
 */
export interface PageSeo {
  /** Empty: not written. The caller falls back to the page's name and the store's. */
  title: string;
  /** Empty: not written. The caller falls back to what the store sells. */
  description: string;
}

/** The page's own title and description, in the page's language or the store's default one. */
export function seoOf(template: { fields: readonly Field[] }, settings: unknown, page: PageKey, language: Language, defaultLanguage: Language): PageSeo {
  const read = (part: "title" | "description"): string => {
    const field = template.fields.find((item) => item.seo?.page === page && item.seo.part === part);
    const value = field ? valueAt(settings, field.path) : undefined;
    const text = value !== null && typeof value === "object" ? textIn(value as Localized, language, defaultLanguage) : "";
    return typeof text === "string" ? text.trim() : "";
  };
  return { title: read("title"), description: read("description") };
}

/**
 * A text no longer than `max`, cut at a word and never in the middle of one, for a description
 * taken from a longer fact. A text that fits is returned as it is.
 */
export function clipText(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const atWord = cut.lastIndexOf(" ");
  return `${(atWord > max / 2 ? cut.slice(0, atWord) : cut).replace(/[\s,.;:،؛-]+$/u, "")}…`;
}
