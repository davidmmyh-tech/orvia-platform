import { carriedSettings, COLOR_ROLES, type ColorRole, defaultSettings, DEFAULT_TEMPLATE, isPrivateTemplate, isTemplateKey, readSettings, type TemplateDefinition, type TemplateKey, templates } from "@orvistra/templates";

/**
 * From what a store keeps to what its pages are drawn from (docs/features/sites/templates.md).
 * Pure: no database.
 */

/** The store's template; a key no template has any more is the default one. */
export const templateOf = (key: string): TemplateDefinition<Record<string, unknown>> =>
  templates[isTemplateKey(key) ? key : DEFAULT_TEMPLATE] as unknown as TemplateDefinition<Record<string, unknown>>;

/**
 * A store's settings for its template, whole: what it saved, brought forward to the template's
 * current version, or the template's defaults when it saved nothing. `unreadable` says saved
 * settings could not be read (broken, or of a newer version): the page then shows the defaults
 * rather than an error, and the settings stay as they are for whoever can repair them.
 */
export function settingsOf(template: TemplateDefinition<Record<string, unknown>>, saved: { settings: unknown; version: number } | null): { settings: Record<string, unknown>; unreadable: boolean } {
  if (!saved) return { settings: defaultSettings(template), unreadable: false };
  const read = readSettings(template, saved.settings, saved.version);
  return read ? { settings: read, unreadable: false } : { settings: defaultSettings(template), unreadable: true };
}

/** Every template there is, private ones included: what a request may name before it is checked. */
export const TEMPLATE_KEYS: TemplateKey[] = Object.keys(templates).filter(isTemplateKey);

/**
 * The templates a store may choose: every public one, and the private ones staff granted to its
 * account (docs/features/sites/custom-designs.md). The one answer to that question: a template for
 * one customer, or one a plan pays for, is decided here and nowhere else.
 */
export const choosableTemplates = (granted: readonly string[]): TemplateKey[] => TEMPLATE_KEYS.filter((key) => !isPrivateTemplate(key) || granted.includes(key));

/**
 * A store's settings in a template it may not use yet: the ones it saved there before, or, the
 * first time, what the person made their own in the store's template and the defaults for the rest.
 */
export function settingsIn(template: TemplateDefinition<Record<string, unknown>>, saved: { settings: unknown; version: number } | null, now: { template: TemplateDefinition<Record<string, unknown>>; settings: Record<string, unknown> }): Record<string, unknown> {
  if (template.key === now.template.key) return now.settings;
  return saved ? settingsOf(template, saved).settings : carriedSettings(now.template, now.settings, template);
}

/** The brand kit's first colour of each role a store's theme has. */
export function colorsByRole(colors: ReadonlyArray<{ hex: string; role: string | null }>): Record<ColorRole, string | null> {
  return Object.fromEntries(COLOR_ROLES.map((role) => [role, colors.find((color) => color.role === role)?.hex ?? null])) as Record<ColorRole, string | null>;
}
