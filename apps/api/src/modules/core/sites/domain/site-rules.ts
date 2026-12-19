import { COLOR_ROLES, type ColorRole, defaultSettings, DEFAULT_TEMPLATE, isTemplateKey, readSettings, type TemplateDefinition, templates } from "@orvistra/templates";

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

/** The brand kit's first colour of each role a store's theme has. */
export function colorsByRole(colors: ReadonlyArray<{ hex: string; role: string | null }>): Record<ColorRole, string | null> {
  return Object.fromEntries(COLOR_ROLES.map((role) => [role, colors.find((color) => color.role === role)?.hex ?? null])) as Record<ColorRole, string | null>;
}
