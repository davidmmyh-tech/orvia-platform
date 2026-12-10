import { landingContent } from "./landing";
import { contact, privacy, terms } from "./legal";
import type { ContactPage, LandingContent, LegalDocument, Locale } from "./types";

export type {
  AgentRef,
  ContactPage,
  LandingContent,
  LegalDocument,
  Locale,
  LocalizedText,
  TaskTone,
} from "./types";
export {
  defaultLocale,
  isLocale,
  LOCALE_COOKIE,
  localizeHref,
  locales,
  pathFor,
} from "./types";

/**
 * The only way apps read landing copy. Today it returns the local file.
 * When the CMS exists, change this function to fetch from the CMS API.
 * The pages do not change.
 */
export async function getLandingContent(locale: Locale): Promise<LandingContent & { locale: Locale }> {
  return { ...landingContent, locale };
}

/** Legal pages by slug. Replace with CMS content later. */
export async function getLegalDocument(slug: "privacy" | "terms"): Promise<LegalDocument> {
  return slug === "privacy" ? privacy : terms;
}

export async function getContactPage(): Promise<ContactPage> {
  return contact;
}

/** Pick the text for a locale from a LocalizedText value. */
export function t(text: Record<Locale, string>, locale: Locale): string {
  return text[locale];
}
export { getPricing, type Pricing, type PricingPlan } from "./pricing";
