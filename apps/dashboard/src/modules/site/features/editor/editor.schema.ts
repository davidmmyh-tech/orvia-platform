import {
  applyChanges,
  changeableFields,
  type ChangeProblem,
  type ChangeRule,
  changesBetween,
  defaultSettings,
  EMPTY,
  type Field,
  type FieldGroup,
  type Language,
  LANGUAGES,
  type SettingChanges,
  type StoreFacts,
  toPage,
  valueAt,
} from "@orvistra/templates";
import type { Template } from "../../shared/template";

/**
 * The editor's rules (sites/editor.md). Pure: no React, no API. The editor is generic: it knows
 * the kinds of input a template's fields name and nothing about any template. What may be saved
 * is decided by the template's own schema, the same code the API runs (`applyChanges` in
 * `@orvistra/templates`), so a refusal shows before anything is sent; the API still checks.
 */
export type Settings = Record<string, unknown>;

/** How long after the last keystroke a change is saved. The preview does not wait for it. */
export const SAVE_DELAY_MS = 600;

/** The text of each refusal: the API's rule (or the schema's) to a message key. A rule not known yet reads as "check this". */
const PROBLEM_KEYS = {
  unknown_setting: "site.editor.problem.invalid",
  too_long: "site.editor.problem.too_long",
  too_many: "site.editor.problem.too_many",
  invalid: "site.editor.problem.invalid",
  not_a_picture: "site.editor.problem.not_a_picture",
  not_a_video: "site.editor.problem.not_a_video",
} as const satisfies Record<ChangeRule | "not_a_picture" | "not_a_video", string>;
export type ProblemKey = (typeof PROBLEM_KEYS)[keyof typeof PROBLEM_KEYS];
export const problemKey = (rule: string): ProblemKey =>
  Object.hasOwn(PROBLEM_KEYS, rule)
    ? PROBLEM_KEYS[rule as keyof typeof PROBLEM_KEYS]
    : "site.editor.problem.invalid";

/** A group's own fields, in the template's order: those shown as inputs of the group (a list's item fields belong to its list). */
export const fieldsOf = (template: Template, group: FieldGroup): Field[] =>
  changeableFields(template).filter((field) => field.group === group.key);

/**
 * The groups in the parts the editor lists them in: the home page's sections, what is the whole
 * site's, then the other pages. The template's own order is kept inside a part; an empty part is left out.
 */
export function partsOf(
  template: Pick<Template, "groups">,
): Array<{ key: "home" | "site" | "pages"; groups: FieldGroup[] }> {
  const partOf = ({ page }: FieldGroup) =>
    page === undefined ? "site" : page === "home" ? "home" : "pages";
  return (["home", "site", "pages"] as const)
    .map((key) => ({ key, groups: template.groups.filter((group) => partOf(group) === key) }))
    .filter((part) => part.groups.length > 0);
}

/** The fields of one item of a list, each with the key it has inside the item. */
export function itemFields(template: Template, list: Field): Array<Field & { key: string }> {
  const prefix = `${list.path}[].`;
  return template.fields
    .filter(
      (field) => field.path.startsWith(prefix) && !field.path.slice(prefix.length).includes("."),
    )
    .map((field) => ({ ...field, key: field.path.slice(prefix.length) }));
}

/** What a setting holds before anyone fills it, by its kind. */
function emptyValue(field: Field): unknown {
  switch (field.kind) {
    case "text":
    case "longText":
      return EMPTY;
    case "toggle":
      return false;
    case "url":
      return "";
    case "link":
      return toPage("home");
    case "choice":
      return field.options?.[0]?.value ?? "";
    case "list":
      return [];
    default:
      return null;
  }
}

/** A new item for a list: every one of its fields, empty. */
export const emptyItem = (template: Template, list: Field): Record<string, unknown> =>
  Object.fromEntries(itemFields(template, list).map((field) => [field.key, emptyValue(field)]));

/** What names an item in its summary row: the text of the field the list points at, in the language being edited, then the other. */
/** `titleField`: the field the list points at, when its value is one of a set: the item is then named by that choice's label, in the page's language. */
export function itemTitle(
  item: unknown,
  list: Field,
  language: Language,
  titleField?: Field,
  locale: Language = language,
): string {
  const value =
    list.itemTitle && typeof item === "object" && item !== null
      ? (item as Record<string, unknown>)[list.itemTitle]
      : undefined;
  if (typeof value === "string")
    return (
      titleField?.options?.find((option) => option.value === value)?.label[locale] ?? value
    ).trim();
  if (typeof value !== "object" || value === null) return "";
  const text = value as Partial<Record<Language, string>>;
  return (text[language] || text[language === "en" ? "ar" : "en"] || "").trim();
}

/** A list with one item moved one place towards the start or the end. The same list when it cannot move. */
export function moved<T>(items: readonly T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (to < 0 || to >= items.length) return [...items];
  const next = [...items];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}

/**
 * What is wrong with the settings as they are in the editor, by field. Checked against the
 * template's defaults, so every field that differs from them is looked at.
 */
export function problemsIn(template: Template, settings: Settings): ChangeProblem[] {
  const base = defaultSettings(template);
  const result = applyChanges(template, base, changesBetween(template, base, settings));
  return "problems" in result ? result.problems : [];
}

/**
 * What to send: every field that differs from what the API last took, except those with a
 * problem (they stay in the editor until fixed) and those the API already refused as they are.
 */
export function changesToSave(
  template: Template,
  saved: Settings,
  settings: Settings,
  problems: readonly ChangeProblem[],
  refused: Readonly<Record<string, string>>,
): SettingChanges {
  const changes = changesBetween(template, saved, settings);
  for (const path of Object.keys(changes)) {
    if (
      problems.some((problem) => problem.path === path) ||
      refused[path] === JSON.stringify(changes[path])
    )
      delete changes[path];
  }
  return changes;
}

/** The settings the preview is sent: the editor's, with each field that has a problem as it was last saved, so the page always reads. */
export function settingsToShow(
  template: Template,
  saved: Settings,
  settings: Settings,
  problems: readonly ChangeProblem[],
): Settings {
  if (problems.length === 0) return settings;
  const changes = changesBetween(template, saved, settings);
  for (const { path } of problems) delete changes[path];
  const result = applyChanges(template, saved, changes);
  return "settings" in result ? (result.settings as Settings) : saved;
}

/** How many of a group's fields have a problem, for the group's row. */
export const problemCount = (
  template: Template,
  group: FieldGroup,
  problems: readonly ChangeProblem[],
): number =>
  fieldsOf(template, group).filter((field) =>
    problems.some((problem) => problem.path === field.path),
  ).length;

/** True for a text written in the store's default language and not in `language`: shoppers then read the default one's. */
export const isUntranslated = (
  value: unknown,
  language: Language,
  defaultLanguage: Language,
): boolean => {
  if (language === defaultLanguage || typeof value !== "object" || value === null) return false;
  const text = value as Partial<Record<Language, unknown>>;
  const written = (in_: Language) => typeof text[in_] === "string" && text[in_].trim() !== "";
  return written(defaultLanguage) && !written(language);
};

/**
 * How many of a group's texts are not written in `language` yet, a list's items included. Zero
 * for the store's default language: a text empty there is the template's own to fill.
 */
export function untranslatedCount(
  template: Template,
  group: FieldGroup,
  settings: Settings,
  language: Language,
  defaultLanguage: Language,
): number {
  if (language === defaultLanguage) return 0;
  const isText = (field: Field) => field.kind === "text" || field.kind === "longText";
  let count = 0;
  for (const field of fieldsOf(template, group)) {
    const value = valueAt(settings, field.path);
    if (isText(field) && isUntranslated(value, language, defaultLanguage)) count += 1;
    if (field.kind !== "list" || !Array.isArray(value)) continue;
    const texts = itemFields(template, field).filter(isText);
    for (const item of value as Array<Record<string, unknown>>)
      count += texts.filter((sub) =>
        isUntranslated(item?.[sub.key], language, defaultLanguage),
      ).length;
  }
  return count;
}

/** The other language of a store's two. */
export const otherLanguage = (language: Language): Language =>
  LANGUAGES.find((item) => item !== language) ?? language;

/** What the template says about the settings that is no refusal (a colour hard to read): a message key by field. Nothing while a setting has a problem. */
const WARNING_KEYS = {
  text_hard_to_read: "site.editor.warning.text_hard_to_read",
  main_hard_to_see: "site.editor.warning.main_hard_to_see",
} as const;
export type WarningKey =
  (typeof WARNING_KEYS)[keyof typeof WARNING_KEYS] | "site.editor.warning.other";
export function warningsIn(
  template: Template,
  settings: Settings,
  facts: StoreFacts,
  problems: readonly ChangeProblem[],
): Record<string, WarningKey> {
  if (!template.checks || problems.length > 0) return {};
  try {
    return Object.fromEntries(
      template
        .checks(settings, facts)
        .map(({ path, rule }) => [
          path,
          Object.hasOwn(WARNING_KEYS, rule)
            ? WARNING_KEYS[rule as keyof typeof WARNING_KEYS]
            : "site.editor.warning.other",
        ]),
    );
  } catch {
    // Settings the template cannot read yet (half typed): nothing to say about them.
    return {};
  }
}

/** A value by a field's path. */
export const settingAt = (settings: Settings, path: string): unknown => valueAt(settings, path);
