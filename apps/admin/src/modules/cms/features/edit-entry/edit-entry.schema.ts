import { ApiError } from "@orvistra/api-client";
import { type ContentKey, contentSchemas, emptyStringPaths } from "@orvistra/content/schemas";
import type { FieldErrors, Resolver } from "react-hook-form";
import type { z } from "zod";
import { errorKeyOf } from "@orvistra/api-client/form";

/**
 * The entry editor's rules. Pure: no React. The form is built from the entry's zod schema
 * in @orvistra/content, the same schema the API validates saves with.
 */

export type ContentValues = Record<string, unknown>;

/** What control a part of the schema gets. */
export type FieldNode =
  | { kind: "localized"; long: boolean }
  | { kind: "text"; long: boolean }
  | { kind: "number" }
  | { kind: "boolean" }
  | { kind: "enum"; options: string[] }
  | { kind: "fixed" }
  | { kind: "object"; fields: [name: string, node: FieldNode][] }
  | { kind: "array"; item: FieldNode; max: number | null; empty: () => unknown };

type AnySchema = z.ZodType & { def: Record<string, unknown> & { type: string; checks?: unknown[] } };
type CheckDef = { check: string; maximum?: number };

const LONG_TEXT = 120;

function maxOf(schema: AnySchema): number | null {
  const defs = (schema.def.checks ?? []).map((item) => (item as { _zod: { def: CheckDef } })._zod.def);
  return defs.find((def) => def.check === "max_length")?.maximum ?? null;
}

const isLocalizedText = (shape: Record<string, AnySchema>) =>
  Object.keys(shape).sort().join() === "ar,en" && shape.en!.def.type === "string" && shape.ar!.def.type === "string";

/** Reads a zod schema into the editor's controls. */
export function describeSchema(schema: z.ZodType): FieldNode {
  const s = schema as AnySchema;
  switch (s.def.type) {
    case "optional":
    case "default":
      return describeSchema(s.def.innerType as z.ZodType);
    case "string":
      return { kind: "text", long: (maxOf(s) ?? 0) > LONG_TEXT };
    case "number":
      return { kind: "number" };
    case "boolean":
      return { kind: "boolean" };
    case "enum":
      return { kind: "enum", options: (s as unknown as z.ZodEnum).options as string[] };
    case "literal":
      return { kind: "fixed" };
    case "array": {
      const element = s.def.element as z.ZodType;
      return { kind: "array", item: describeSchema(element), max: maxOf(s), empty: () => emptyValue(element) };
    }
    case "object": {
      const shape = s.def.shape as Record<string, AnySchema>;
      if (isLocalizedText(shape)) return { kind: "localized", long: (maxOf(shape.en!) ?? 0) > LONG_TEXT };
      return { kind: "object", fields: Object.entries(shape).map(([name, child]) => [name, describeSchema(child)]) };
    }
    default:
      throw new Error(`Unsupported content schema type: ${s.def.type}`);
  }
}

/** A blank value of a schema, for a new list item. Optional fields are left out. */
export function emptyValue(schema: z.ZodType): unknown {
  const s = schema as AnySchema;
  switch (s.def.type) {
    case "string":
      return "";
    case "number":
      return 0;
    case "boolean":
      return false;
    case "enum":
      return ((s as unknown as z.ZodEnum).options as string[])[0];
    case "literal":
      return (s.def.values as unknown[])[0];
    case "array":
      return [];
    case "default":
      return emptyValue(s.def.innerType as z.ZodType);
    case "object":
      return Object.fromEntries(
        Object.entries(s.def.shape as Record<string, AnySchema>)
          .filter(([, child]) => child.def.type !== "optional")
          .map(([name, child]) => [name, emptyValue(child)]),
      );
    default:
      return undefined;
  }
}

type Localized = { en?: unknown; ar?: unknown };
const textOf = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** A localized value in the reader's language, else the other one, else "". */
export function localizedText(value: unknown, locale: "en" | "ar"): string {
  const v = (value ?? {}) as Localized;
  return textOf(v[locale]) || textOf(v[locale === "en" ? "ar" : "en"]);
}

/**
 * What a list item is called in its summary row: its own text, or its first filled text
 * field (localized first, in the reader's language). null when everything is empty.
 */
export function itemTitle(node: FieldNode, value: unknown, locale: "en" | "ar"): string | null {
  if (node.kind === "localized") return localizedText(value, locale) || null;
  if (node.kind === "text") return textOf(value) || null;
  if (node.kind !== "object") return null;
  const fields = (value ?? {}) as Record<string, unknown>;
  for (const [name, child] of node.fields) {
    if (child.kind === "localized" && localizedText(fields[name], locale)) return localizedText(fields[name], locale);
  }
  for (const [name, child] of node.fields) {
    if (child.kind === "text" && textOf(fields[name])) return textOf(fields[name]);
  }
  return null;
}

/** The message under a field, for a rule from zod or from the API's `details`. */
export function ruleMessage(rule: string): string {
  if (rule === "required") return "validation.required";
  if (rule === "tooLong" || rule === "too_big") return "validation.tooLong";
  return "validation.invalid";
}

export type FieldError = { path: string; message: string };

/** Turns field errors into React Hook Form's nested error object. */
export function toFormErrors(errors: FieldError[]): FieldErrors<ContentValues> {
  const result: Record<string, unknown> = {};
  for (const { path, message } of errors) {
    const parts = path.split(".");
    let node = result;
    parts.forEach((part, index) => {
      if (index === parts.length - 1) node[part] ??= { type: "validate", message };
      else node = (node[part] ??= {}) as Record<string, unknown>;
    });
  }
  return result as FieldErrors<ContentValues>;
}

/** Validates the form with the entry's schema. Drafts may hold empty fields. */
export function contentResolver(key: ContentKey): Resolver<ContentValues> {
  return async (values) => {
    const result = contentSchemas[key].safeParse(values);
    if (result.success) return { values: result.data as ContentValues, errors: {} };
    const errors = result.error.issues.map((issue) => ({ path: issue.path.join("."), message: ruleMessage(issue.code) }));
    return { values: {}, errors: toFormErrors(errors) };
  };
}

/** Publishing needs every field filled: both languages, every link. */
export function emptyFieldErrors(values: ContentValues): FieldError[] {
  return emptyStringPaths(values).map((path) => ({ path, message: "validation.required" }));
}

/**
 * Where a failed save or publish shows: `validation_failed` details under their fields
 * (paths such as `hero.headline.ar`), anything else on the form's own line.
 */
export function placeContentError(error: unknown): { fields: FieldError[]; root: string | null } {
  if (error instanceof ApiError && error.errorCode === "validation_failed" && error.details.length > 0) {
    return { fields: error.details.map((detail) => ({ path: detail.field, message: ruleMessage(detail.rule) })), root: null };
  }
  return { fields: [], root: errorKeyOf(error) };
}
