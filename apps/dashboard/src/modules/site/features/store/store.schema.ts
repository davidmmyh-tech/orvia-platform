/**
 * The store form's rules: its address, country and languages. Mirrors the API's `SaveStoreDto`
 * and its slug rules (`core/sites/domain/slug-rules.ts`: 3 to 40 characters, lowercase letters,
 * digits and single hyphens between them); the API checks again, and alone knows the reserved
 * names and which addresses are taken.
 */
import { z } from "zod";
import type { Store, StoreBody, StoreLanguage } from "../../shared/site.service";

export const STORE_LANGUAGES = ["en", "ar"] as const satisfies readonly StoreLanguage[];
const SLUG_MIN = 3;
const SLUG_MAX = 40;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const storeSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .min(1, { error: "validation.required" })
      .regex(SLUG_PATTERN, { error: "site.slug.invalid" })
      .min(SLUG_MIN, { error: "site.slug.too_short" })
      .max(SLUG_MAX, { error: "site.slug.too_long" }),
    country: z.string().regex(/^[A-Z]{2}$/, { error: "validation.required" }),
    languages: z.array(z.enum(STORE_LANGUAGES)).min(1, { error: "validation.pickOne" }),
    defaultLanguage: z.enum(STORE_LANGUAGES),
  })
  .refine((values) => values.languages.includes(values.defaultLanguage), { path: ["defaultLanguage"], error: "site.defaultLanguage.notChosen" });

export type StoreValues = z.infer<typeof storeSchema>;

/** What the form opens with: the store's facts, or what is offered before it is set up. */
export function storeValues(store: Store, pageLanguage: StoreLanguage): StoreValues {
  if (store.setUp) {
    return { slug: store.slug ?? "", country: store.country ?? "", languages: store.languages, defaultLanguage: store.defaultLanguage ?? store.languages[0] ?? pageLanguage };
  }
  return { slug: store.suggested?.slug ?? "", country: store.suggested?.country ?? "", languages: [pageLanguage], defaultLanguage: pageLanguage };
}

/** The languages after one is ticked or cleared, in the fixed order, and a default that is still one of them. */
export function withLanguage(values: Pick<StoreValues, "languages" | "defaultLanguage">, language: StoreLanguage, chosen: boolean) {
  const languages = STORE_LANGUAGES.filter((one) => (one === language ? chosen : values.languages.includes(one)));
  const defaultLanguage = languages.includes(values.defaultLanguage) ? values.defaultLanguage : (languages[0] ?? values.defaultLanguage);
  return { languages, defaultLanguage };
}

/** True when the text could be an address, so asking the API about it is worth it. */
export const couldBeSlug = (text: string): boolean => text.length >= SLUG_MIN && text.length <= SLUG_MAX && SLUG_PATTERN.test(text);

export const toStoreBody = (values: StoreValues): StoreBody => ({ ...values });
