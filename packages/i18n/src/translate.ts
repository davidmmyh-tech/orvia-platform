import type { Locale } from "./locale";
import type { Messages } from "./messages";

export type FormatValues = Record<string, string | number>;

export type Translator<Keys extends string> = (key: Keys, values?: FormatValues) => string;

/** Fills `{name}` placeholders; unknown placeholders are left as they are. */
export function format(template: string, values?: FormatValues): string {
  if (!values) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in values ? String(values[name]) : match,
  );
}

export function createTranslator<Keys extends string>(
  messages: Messages<Keys>,
  locale: Locale,
): Translator<Keys> {
  return (key, values) => format(messages[locale][key], values);
}
