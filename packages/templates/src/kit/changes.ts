import type { Field } from "./fields.ts";
import type { TemplateDefinition } from "./template.ts";

/**
 * Changing a store's settings a setting at a time (plan 10, stage 5: every edit is saved by
 * itself, in the background). A change names one of the template's fields by its path and gives
 * its whole new value: a text's two languages together, a link whole, a list whole. The result is
 * checked by the template's schema as a whole. Pure; the API and the editor use the same code, so
 * the editor's check is the API's.
 */
export type SettingChanges = Record<string, unknown>;

/** Why a change was refused, by the field it belongs to. The rule is a key, never a sentence. */
export const CHANGE_RULES = ["unknown_setting", "too_long", "too_many", "invalid"] as const;
export type ChangeRule = (typeof CHANGE_RULES)[number];
export interface ChangeProblem {
  path: string;
  rule: ChangeRule;
}

/** The fields a change may name: those that are not inside a list's item (an item changes with its list). */
export const changeableFields = (template: Pick<TemplateDefinition, "fields">): Field[] => template.fields.filter((field) => !field.path.includes("[]"));

const isPlain = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
/** Names that reach an object's own machinery, never a setting. */
const UNSAFE = new Set(["__proto__", "prototype", "constructor"]);

/** The value at a field's path, or undefined. */
export function valueAt(settings: unknown, path: string): unknown {
  let at: unknown = settings;
  for (const key of path.split(".")) {
    if (!isPlain(at) || !Object.hasOwn(at, key)) return undefined;
    at = at[key];
  }
  return at;
}

/** A copy of the settings with one field's value replaced. Nothing of the original is changed. */
export function withValue(settings: unknown, path: string, value: unknown): Record<string, unknown> {
  const [head = "", ...rest] = path.split(".");
  const base = isPlain(settings) ? settings : {};
  return { ...base, [head]: rest.length === 0 ? value : withValue(base[head], rest.join("."), value) };
}

/** The field a schema issue belongs to: the one whose path the issue's path starts with. */
function fieldOf(fields: readonly Field[], issuePath: ReadonlyArray<PropertyKey>): string | null {
  const parts = issuePath.filter((part): part is string => typeof part === "string");
  for (let length = parts.length; length > 0; length -= 1) {
    const path = parts.slice(0, length).join(".");
    if (fields.some((field) => field.path === path)) return path;
  }
  return null;
}

const ruleOf = (issue: { code?: string; origin?: unknown }): ChangeRule => (issue.code !== "too_big" ? "invalid" : issue.origin === "array" ? "too_many" : "too_long");

/**
 * The settings with the changes applied, or what is wrong with them. Nothing is applied when any
 * change is refused. A problem the schema finds outside every changed field (stored settings that
 * were already wrong) is reported under the first changed field, so it is never silent.
 */
export function applyChanges<S>(template: TemplateDefinition<S>, settings: S, changes: SettingChanges): { settings: S } | { problems: ChangeProblem[] } {
  const fields = changeableFields(template);
  const paths = Object.keys(changes);
  const unknown = paths.filter((path) => path.split(".").some((part) => UNSAFE.has(part)) || !fields.some((field) => field.path === path));
  if (unknown.length > 0) return { problems: unknown.map((path) => ({ path, rule: "unknown_setting" })) };

  let next: unknown = settings;
  for (const path of paths) next = withValue(next, path, changes[path]);
  const parsed = template.schema.safeParse(next);
  if (parsed.success) return { settings: parsed.data };

  const problems = new Map<string, ChangeRule>();
  for (const issue of parsed.error.issues) {
    const path = fieldOf(fields, issue.path) ?? paths[0] ?? "";
    if (!problems.has(path)) problems.set(path, ruleOf(issue as { code?: string; origin?: unknown }));
  }
  return { problems: [...problems].map(([path, rule]) => ({ path, rule })) };
}

/** The changes that turn one set of settings into another: each field whose value differs, with its new value. */
export function changesBetween(template: Pick<TemplateDefinition, "fields">, from: unknown, to: unknown): SettingChanges {
  const changes: SettingChanges = {};
  for (const { path } of changeableFields(template)) {
    const value = valueAt(to, path);
    if (JSON.stringify(valueAt(from, path)) !== JSON.stringify(value)) changes[path] = value;
  }
  return changes;
}
