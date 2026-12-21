import { applyChanges, changeableFields, valueAt } from "./changes.ts";
import { SITE_KEY } from "./site-content.ts";
import { defaultSettings, type TemplateDefinition } from "./template.ts";

/**
 * The settings a store starts a template with when it comes from another one
 * (docs/features/sites/templates.md, "Changing template"): the new template's defaults, and over
 * them whatever the person made their own in the old one that has the same place in the new one
 * (the same path and the same kind of field): the opening's title, the About text, a picture, a
 * colour. What was left at the old template's default is not carried, so each template keeps its
 * own first words; a value the new one does not take is left out. What is the store's and not a
 * template's (`site`) is not carried here: it is kept with the store.
 */
export function carriedSettings<From, To>(from: TemplateDefinition<From>, settings: From, to: TemplateDefinition<To>): To {
  const untouched = defaultSettings(from);
  const kinds = new Map(changeableFields(from).map((field) => [field.path, field.kind]));
  return changeableFields(to).reduce<To>((carried, { path, kind }) => {
    if (path.startsWith(`${SITE_KEY}.`) || kinds.get(path) !== kind) return carried;
    const value = valueAt(settings, path);
    if (JSON.stringify(value) === JSON.stringify(valueAt(untouched, path))) return carried;
    const next = applyChanges(to, carried, { [path]: value });
    return "settings" in next ? next.settings : carried;
  }, defaultSettings(to));
}
