import type { Locale } from "@orvistra/i18n";
import type { Suggestion } from "../../shared/chat.service";

/** What a new chat suggests (ai-and-chat.md, Suggestions): its name in the person's language, and which were put aside here. Pure. */
export const suggestionId = (each: Pick<Suggestion, "kind" | "ref">): string => `${each.kind}:${each.ref}`;

/** The business's own words for it, in the person's language when it has them. */
export const suggestionName = ({ name }: Pick<Suggestion, "name">, locale: Locale): string => name[locale] || name.en || name.ar;

/** How many put aside are remembered: a suggestion lapses within weeks by itself. */
const REMEMBERED = 50;
export const putAside = (before: readonly string[], id: string): string[] => [...before.filter((each) => each !== id), id].slice(-REMEMBERED);
