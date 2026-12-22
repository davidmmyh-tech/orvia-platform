import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { LiveList } from "@/components/live-list";
import { StorePage } from "@/components/store-page";
import { loadCatalogPage, searchText } from "@/lib/catalog-page";
import { loadCustomPage } from "@/lib/custom-page";
import { readStore } from "@/lib/page-data";
import { jsonLd, storeOrigin } from "@/lib/seo";
import { settings } from "@/lib/settings";
import { LIST_API } from "@/lib/store-routes";
import { pageTitle, storeMetadata } from "@/lib/site";

/**
 * Drawn for each visit: these pages read the address's parameters (a sort, a filter, a search, a
 * variant), and an address somebody makes up must never be kept. What they show is still kept
 * with the store's pages, as the API's answers (docs/features/commerce/storefront-catalog.md).
 */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ store: string; lang: string; path: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load({ params, searchParams }: Props) {
  const { store: slug, lang, path } = await params;
  const store = await readStore(slug);
  if (!store) return null;
  const pathname = `/${path.join("/")}`;
  return { store, answer: (await loadCustomPage(store.id, "kept", lang, "", pathname)) ?? (await loadCatalogPage(store.id, storeOrigin(store, settings().storesDomain), "kept", lang, "", pathname, searchText(await searchParams))) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const found = await load(props);
  if (!found || found.answer.kind === "redirect") return {};
  const { answer, store } = found;
  if (answer.kind === "missing") return { title: pageTitle(answer.site, "notFound") };
  const { storesDomain, indexable } = settings();
  return storeMetadata(answer.meta, answer.site, { origin: storeOrigin(store, storesDomain), indexable });
}

/** The catalog's pages on a store's own address: its products, a category, one product, a search; and its custom pages (docs/features/sites/custom-pages.md). */
export default async function CatalogPage(props: Props) {
  const found = await load(props);
  if (!found || found.answer.kind === "missing") notFound();
  const { answer } = found;
  if (answer.kind === "redirect") permanentRedirect(answer.to);
  return (
    <>
      {answer.data.map((item, index) => (
        <script key={index} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(item) }} />
      ))}
      {answer.live ? (
        <LiveList seed={answer.live} api={LIST_API} page={answer.page} base="" shop={answer.catalog} path={answer.path} pictures={answer.pictures} />
      ) : (
        <StorePage site={answer.site} page={answer.page} base="" catalog={answer.catalog} path={answer.path} pictures={answer.pictures} custom={answer.custom} />
      )}
    </>
  );
}
