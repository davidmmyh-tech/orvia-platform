import type { Metadata } from "next";
import { connection } from "next/server";
import { getContactPage, getLegalDocument, type LegalSlug } from "@/lib/content";
import { pathFor, t, type Locale } from "@orvistra/content";
import { copyFor } from "@/copy";
import { HomePage } from "@/components/home/home-page";
import { LegalPage as LegalDocumentView } from "@/components/legal-page";
import { ContactPageView } from "@/components/contact-page";
import { PlanPage } from "@/components/plan/plan-page";

/**
 * Page views shared by the English (root) and Arabic (/ar) route trees.
 * The route files only pick the locale and the slug.
 */

export type PageSlug = "" | LegalSlug | "contact" | "plan";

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
  // One visitor's choice, read from the address: nothing for a search engine.
  if (slug === "plan") return { title: copyFor(locale).planPage.title, alternates, robots: { index: false } };
  const doc = await getLegalDocument(slug);
  return { title: t(doc.title, locale), alternates };
}

export async function LandingView({ locale }: { locale: Locale }) {
  // Per request: the pricing section reads the packages on sale.
  await connection();
  return <HomePage locale={locale} />;
}

export async function LegalView({
  locale,
  slug,
}: {
  locale: Locale;
  slug: LegalSlug;
}) {
  const doc = await getLegalDocument(slug);
  return <LegalDocumentView doc={doc} locale={locale} />;
}

export async function ContactView({ locale }: { locale: Locale }) {
  const page = await getContactPage();
  return <ContactPageView page={page} locale={locale} />;
}

/** Customising a plan before the account; the choice is in the address. */
export async function PlanView({ locale, search }: { locale: Locale; search: Promise<Record<string, string | string[] | undefined>> }) {
  const params = new URLSearchParams(Object.entries(await search).flatMap(([name, value]) => (typeof value === "string" ? [[name, value]] : [])));
  return <PlanPage locale={locale} params={params} />;
}
