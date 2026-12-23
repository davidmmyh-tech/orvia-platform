import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StorePage } from "@/components/store-page";
import { readShop } from "@/lib/catalog-page";
import { contactFormFor } from "@/components/contact-form-for";
import { readMessageForm, readSite, readStore } from "@/lib/page-data";
import { jsonLd, storeOrigin, structuredData } from "@/lib/seo";
import { settings } from "@/lib/settings";
import { MESSAGES_API } from "@/lib/store-routes";
import { inLanguage, pageAt, pageMeta, storeMetadata } from "@/lib/site";

/** No store is known at build time: each store's page is rendered at its first visit, then kept. */
export const dynamicParams = true;
export function generateStaticParams(): { store: string; lang: string; path: string[] }[] {
  return [];
}

type Props = { params: Promise<{ store: string; lang: string; path?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { store: slug, lang, path } = await params;
  const store = await readStore(slug);
  if (!store) return {};
  const site = inLanguage(await readSite(store.id, "kept"), lang);
  const { storesDomain, indexable } = settings();
  // The store's public address: where its shared links and its other language's pages lead.
  return storeMetadata(pageMeta(site, pageAt(path), ""), site, { origin: storeOrigin(store, storesDomain), indexable });
}

/**
 * Every page of a store that its template draws (docs/features/sites/templates.md), in the
 * language of its address. A path that is no page shows the template's "not found"; the proxy
 * has already given that answer its 404 and sent every such path here as one, so it is kept once.
 */
export default async function Page({ params }: Props) {
  const { store: slug, lang, path } = await params;
  const store = await readStore(slug);
  if (!store) notFound();
  const site = inLanguage(await readSite(store.id, "kept"), lang);
  const page = pageAt(path);
  const contact = page === "contact" && (await readMessageForm(store.id)) ? contactFormFor(site, MESSAGES_API) : null;
  return (
    <>
      {/* Who the store is, for a search engine: the platform's, on the home page only (docs/features/sites/seo.md). */}
      {page === "home" && structuredData(site, storeOrigin(store, settings().storesDomain)).map((item, index) => <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(item) }} />)}
      <StorePage site={site} page={page} base="" contact={contact} catalog={await readShop(store.id, "kept", lang, "", page === "home", storeOrigin(store, settings().storesDomain))} />
    </>
  );
}
