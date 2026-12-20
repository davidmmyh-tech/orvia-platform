import type { Metadata } from "next";
import { connection } from "next/server";
import { getContactPage, getLegalDocument } from "@/lib/content";
import { pathFor, t, type Locale } from "@orvistra/content";
import { copyFor } from "@/copy";
import { HomePage } from "@/components/home/home-page";
import { LegalPage as LegalDocumentView } from "@/components/legal-page";
import { ContactPageView } from "@/components/contact-page";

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
    const copy = copyFor(locale);
    return { title: copy.siteName, description: copy.description, alternates };
  }
  if (slug === "contact") {
    const page = await getContactPage();
    return { title: t(page.title, locale), alternates };
  }
  const doc = await getLegalDocument(slug);
  return { title: t(doc.title, locale), alternates };
}

export async function LandingView({ locale }: { locale: Locale }) {
  // Per request: the pricing section reads the packages on sale and the visitor's region.
  await connection();
  return <HomePage locale={locale} />;
}

export async function LegalView({
  locale,
  slug,
}: {
  locale: Locale;
  slug: "privacy" | "terms";
}) {
  const doc = await getLegalDocument(slug);
  return <LegalDocumentView doc={doc} locale={locale} />;
}

export async function ContactView({ locale }: { locale: Locale }) {
  const page = await getContactPage();
  return <ContactPageView page={page} locale={locale} />;
}
