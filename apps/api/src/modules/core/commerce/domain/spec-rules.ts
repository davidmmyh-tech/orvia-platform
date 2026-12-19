import { CATALOG_LANGUAGES, isWritten, type LocalText, SPEC_TEXT_MAX, textOf, tidyText } from "./catalog-rules";

/**
 * A store's specs and a product's values for them (docs/features/commerce/catalog.md). A spec is
 * a fact (material, weight), defined once per store and valued per product; it never makes a
 * variant and never touches stock. Pure.
 */
export const SPEC_TYPES = ["text", "number", "choice"] as const;
export type SpecType = (typeof SPEC_TYPES)[number];

export interface SpecChoice {
  id: string;
  label: LocalText;
}
export interface SpecNow {
  id: string;
  type: SpecType;
  choices: SpecChoice[];
}
/** A product's value for one spec: one of the three, by the spec's type. */
export interface SpecValue {
  specId: string;
  text: LocalText | null;
  number: number | null;
  choiceId: string | null;
}
export type StoredSpecs = Record<string, LocalText | number | string>;

/** A spec's choices as stored, whatever the column holds. */
export function choicesOf(value: unknown): SpecChoice[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((choice) => (choice && typeof choice === "object" && typeof (choice as { id?: unknown }).id === "string" ? [{ id: (choice as { id: string }).id, label: textOf((choice as { label?: unknown }).label) }] : []));
}

/**
 * What a product says for each spec, as it will be stored, or which values are refused. A value
 * that is empty (no text, null) is no value: the spec is simply not stated for this product.
 */
export function checkSpecValues(specs: readonly SpecNow[], values: ReadonlyArray<{ specId: string; text?: { en?: string; ar?: string } | null; number?: number | null; choiceId?: string | null }>): { stored: StoredSpecs } | { problems: Array<{ field: string; rule: string }> } {
  const known = new Map(specs.map((spec) => [spec.id, spec]));
  const stored: StoredSpecs = {};
  const problems: Array<{ field: string; rule: string }> = [];
  values.forEach((value, at) => {
    const field = `specs.${String(at)}`;
    const spec = known.get(value.specId);
    if (!spec) return void problems.push({ field, rule: "unknown" });
    if (Object.hasOwn(stored, spec.id)) return void problems.push({ field, rule: "repeated" });
    if (spec.type === "text") {
      const text = tidyText(value.text ?? undefined);
      if (CATALOG_LANGUAGES.some((language) => text[language].length > SPEC_TEXT_MAX)) return void problems.push({ field, rule: "too_long" });
      if (isWritten(text)) stored[spec.id] = text;
    } else if (spec.type === "number") {
      if (value.number === null || value.number === undefined) return;
      if (!Number.isFinite(value.number) || Math.abs(value.number) > 1e12) return void problems.push({ field, rule: "not_a_number" });
      stored[spec.id] = value.number;
    } else {
      if (!value.choiceId) return;
      if (!spec.choices.some((choice) => choice.id === value.choiceId)) return void problems.push({ field, rule: "not_a_choice" });
      stored[spec.id] = value.choiceId;
    }
  });
  return problems.length > 0 ? { problems } : { stored };
}

/** A product's stored values as they are read: in the specs' order, and only what its spec still takes (a spec or a choice deleted since is left out). */
export function specValuesOf(specs: readonly SpecNow[], stored: unknown): SpecValue[] {
  const from = stored && typeof stored === "object" && !Array.isArray(stored) ? (stored as Record<string, unknown>) : {};
  return specs.flatMap((spec): SpecValue[] => {
    const value = from[spec.id];
    const none = { specId: spec.id, text: null, number: null, choiceId: null };
    if (spec.type === "text") return value && typeof value === "object" && isWritten(textOf(value)) ? [{ ...none, text: textOf(value) }] : [];
    if (spec.type === "number") return typeof value === "number" && Number.isFinite(value) ? [{ ...none, number: value }] : [];
    return typeof value === "string" && spec.choices.some((choice) => choice.id === value) ? [{ ...none, choiceId: value }] : [];
  });
}
