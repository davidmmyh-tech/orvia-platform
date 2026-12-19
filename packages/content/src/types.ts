import type { z } from "zod";
import type {
  agentRefSchema,
  contactPageSchema,
  landingContentSchema,
  legalDocumentSchema,
  linkSchema,
  taskToneSchema,
} from "./schemas.ts";

/**
 * Shape of everything the landing page shows, inferred from the zod schemas
 * (schemas.ts). The CMS stores content in this shape, so keep it stable.
 */

export type Locale = "en" | "ar";

export const locales: readonly Locale[] = ["en", "ar"] as const;

export const defaultLocale: Locale = "en";

/** Cookie that remembers the visitor's language choice. English is the default when it is absent. */
export const LOCALE_COOKIE = "orvistra-locale";

export type LocalizedText = Record<Locale, string>;

export type Link = z.infer<typeof linkSchema>;

/** Agent ids match `agents` in @orvistra/brand, which supplies the color. */
export type AgentRef = z.infer<typeof agentRefSchema>;

export type TaskTone = z.infer<typeof taskToneSchema>;

export type LandingContent = z.infer<typeof landingContentSchema>;

/** A legal page (privacy policy or terms). Drafts until reviewed by counsel. */
export type LegalDocument = z.infer<typeof legalDocumentSchema>;

export type ContactPage = z.infer<typeof contactPageSchema>;

/**
 * URL for a page in a locale. English is at the root ("/", "/privacy");
 * Arabic is under "/ar" ("/ar", "/ar/privacy"). `slug` is "" for the home page.
 */
export function pathFor(locale: Locale, slug = ""): string {
  const base = locale === "en" ? "" : "/ar";
  const path = `${base}${slug ? `/${slug}` : ""}`;
  return path || "/";
}

/**
 * Resolve a content href for a locale. "#how" means that anchor on the home page;
 * "/privacy" means that page. Other values pass through unchanged.
 */
export function localizeHref(href: string, locale: Locale): string {
  if (href.startsWith("#")) return `${pathFor(locale)}${href}`;
  if (href.startsWith("/")) return pathFor(locale, href.slice(1));
  return href;
}

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}
