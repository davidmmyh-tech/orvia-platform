import type { Metadata } from "next";
import { getContactPage, getLandingContent, getLegalDocument } from "@/lib/content";
import {
  pathFor,
  t,
  type Locale,
} from "@orvistra/content";
import { Closing, Hero, How, Team } from "@/components/landing-sections";
import { LegalPage as LegalDocumentView } from "@/components/legal-page";
import { ContactPageView } from "@/components/contact-page";
import { PricingSection } from "@/components/pricing-section";

/**
 * Page views shared by the English (root) and Arabic (/ar) route trees.
 * The route files only pick the locale and the slug.
 */

export type PageSlug = "" | "privacy" | "terms" | "contact";

/** Metadata for a page in a locale, with links to the same page in the other language. */
export async function pageMetadata(locale: Locale, slug: PageSlug): Promise<Metadata> {
  const alternates = {
    languages: { en: pathFor("en", slug), ar: pathFor("ar", slug) },
  };

  if (slug === "") {
    const content = await getLandingContent(locale);
    return {
      title: t(content.siteName, locale),
      description: t(content.hero.subheadline, locale),
      alternates,
    };
  }
  if (slug === "contact") {
    const page = await getContactPage();
    return { title: t(page.title, locale), alternates };
  }
  const doc = await getLegalDocument(slug);
  return { title: t(doc.title, locale), alternates };
}

export async function LandingView({ locale }: { locale: Locale }) {
  const content = await getLandingContent(locale);
  return (
    <>
      <Hero content={content} locale={locale} />
      <How content={content} locale={locale} />
      <Team content={content} locale={locale} />
      <PricingSection locale={locale} />
      <Closing content={content} locale={locale} />
    </>
  );
}

export async function LegalView({
  locale,
  slug,
}: {
  locale: Locale;
  slug: "privacy" | "terms";
}) {
  const doc = await getLegalDocument(slug);
  return (
    <>
      <LegalDocumentView doc={doc} locale={locale} />
    </>
  );
}

export async function ContactView({ locale }: { locale: Locale }) {
  const page = await getContactPage();
  return (
    <>
      <ContactPageView page={page} locale={locale} />
    </>
  );
}
