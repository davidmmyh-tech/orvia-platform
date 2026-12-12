import type { Locale } from "../../../../generated/prisma/enums";

/** Workspace names for an email sentence, joined in the reader's language. */
export function joinNames(names: string[], locale: Locale): string {
  return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(names);
}
