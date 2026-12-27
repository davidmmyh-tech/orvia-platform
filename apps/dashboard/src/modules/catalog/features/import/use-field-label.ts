import { useT } from "@/lib/i18n";
import { localText } from "../../shared/catalog-rules";
import type { Spec } from "../../shared/catalog.service";
import { type BaseField, optionOf, specIdOf } from "./import-fields";

/** A field's name as the person reads it: ours, an option's with its number, or their own spec's. */
export function useFieldLabel(specs: readonly Spec[]): (field: string) => string {
  const { t, locale } = useT();
  return (field) => {
    const option = optionOf(field);
    if (option) return t(`catalog.import.field.${option.kind}`, { number: option.n });
    const spec = specs.find((each) => `spec:${each.id}` === field);
    if (spec) return localText(spec.name, locale);
    return specIdOf(field as BaseField) === null ? t(`catalog.import.field.${field as Exclude<BaseField, `option_${1 | 2 | 3}` | `value_${1 | 2 | 3}`>}`) : field;
  };
}
