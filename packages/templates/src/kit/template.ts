import type { z } from "zod";
import type { TemplateUses } from "./uses.ts";
import type { TemplateDemo } from "./demo.ts";
import type { StoreFacts } from "./facts.ts";
import type { Field, FieldGroup, SettingNote } from "./fields.ts";
import type { Localized } from "./localized.ts";
import type { ResolvedTheme } from "./theme.ts";

/** A ready section of a custom page: what a person adds and then makes their own. Written as a page is, with the template's own classes. */
export interface PageSection {
  key: string;
  label: Localized;
  html: Localized;
}

/**
 * A template as the platform sees it (plan 10, "The template model"): its own settings, whose
 * shape no other template shares, and what the editor and the fill action need to work with them
 * without knowing the template. Its markup is apart (`view.ts`), so the API never loads it.
 */
export interface TemplateDefinition<S = unknown> {
  key: string;
  /**
   * A custom design made for one merchant (docs/features/sites/custom-designs.md): only an account
   * staff granted it to may choose it, and it is never shown to anyone else (no landing card, no
   * thumbnail, no public sample store). Who may choose it is data in the API, never named here.
   */
  private?: true;
  /** Goes up with every change to the schema that stored settings must follow; each step has a migration. */
  version: number;
  name: Localized;
  /** Who it suits, in a sentence, for the person choosing a template. */
  summary: Localized;
  /** The kinds of products it is made for, a few words each, for the person choosing a template. Its sample store sells one of them. */
  productTypes: Localized[];
  /**
   * Which of the platform's store features its pages use, and how (`uses.ts`): the platform hands
   * it only those, and tells the Web designer what the store has.
   */
  uses: TemplateUses;
  /**
   * What its pages draw, as the Web designer is told before it fills a site (docs/features/sites/fill.md),
   * with `describeUses` after it. Facts about the layout, in English, for a model: never who the
   * template is for or how the site should turn out. Each setting's own note says the rest.
   */
  forDesigner: string;
  /**
   * Its look and feel, as the team is told with `forDesigner` and wherever a picture is made for
   * a store drawn with it (the site's and a page's pictures, a campaign's pictures, product
   * shots): the mood of its pages, and what a picture on them is like (its light, its ground, how
   * the subject sits). In English, for a model, as facts. The store's own colours and fonts are
   * the brand kit's and are never said here.
   */
  look: string;
  schema: z.ZodType<S>;
  groups: FieldGroup[];
  fields: Field[];
  notes: Record<string, SettingNote>;
  /** How this template draws a store's custom pages (docs/features/sites/custom-pages.md). */
  customPage: {
    /** The look of a page that has no style of its own: the store's page and the editor's canvas use this same sheet. */
    css: string;
    sections: PageSection[];
    /** What the Web designer must keep to when it writes a page for a store with this template. English, never shown. */
    instructions: string;
  };
  /** The sample store it is shown with before anyone has a store (docs/features/sites/demo.md): a business that suits it. */
  demo: TemplateDemo;
  /** The store's look with these settings: its own colours and fonts, resolved. */
  theme: (settings: S, facts: StoreFacts) => ResolvedTheme;
  /** Stored settings of an older version, one step forward: `migrations[n]` takes version n to n + 1. */
  migrations: Record<number, (settings: unknown) => unknown>;
  /**
   * What the editor tells the person about settings that are allowed and unwise (a text colour
   * that is hard to read): a rule under the setting's path. Nothing here stops a save.
   */
  checks?: (settings: S, facts: StoreFacts) => Array<{ path: string; rule: string }>;
}

/** The template's settings with nothing chosen: a complete site once the store's facts are added. */
export const defaultSettings = <S>(template: TemplateDefinition<S>): S => template.schema.parse({});

/**
 * Stored settings as the template's current shape: brought forward version by version, then
 * checked. What cannot be read (settings of a newer version, or broken) is null, and the caller
 * shows the defaults: a store's page is never an error because of its settings.
 */
export function readSettings<S>(template: TemplateDefinition<S>, stored: unknown, storedVersion: number): S | null {
  if (!Number.isInteger(storedVersion) || storedVersion < 1 || storedVersion > template.version) return null;
  let settings = stored;
  for (let version = storedVersion; version < template.version; version += 1) {
    const step = template.migrations[version];
    if (!step) return null;
    settings = step(settings);
  }
  const parsed = template.schema.safeParse(settings);
  return parsed.success ? parsed.data : null;
}

/**
 * Every setting's path, as fields and notes name them: `home.hero.title`, and inside a list
 * `home.highlights.items[].title`. A text's two languages are one setting, and so is a link.
 * From the defaults, so a list needs one item there to be seen (tests fill it).
 */
export function settingPaths(settings: unknown, prefix = ""): string[] {
  if (Array.isArray(settings)) return [prefix, ...(settings.length > 0 ? settingPaths(settings[0], `${prefix}[]`) : [])];
  if (settings === null || typeof settings !== "object") return [prefix];
  const value = settings as Record<string, unknown>;
  if (isLocalized(value) || "kind" in value) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => settingPaths(child, prefix ? `${prefix}.${key}` : key));
}

const isLocalized = (value: Record<string, unknown>): boolean => {
  const keys = Object.keys(value);
  return keys.length === 2 && typeof value.en === "string" && typeof value.ar === "string";
};
