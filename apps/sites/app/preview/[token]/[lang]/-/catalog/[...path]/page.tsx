import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, permanentRedirect } from "next/navigation";
import { LivePreview } from "@/components/live-preview";
import { loadCatalogPage, searchText } from "@/lib/catalog-page";
import { readStoreNow } from "@/lib/page-data";
import { settings } from "@/lib/settings";
import { pageTitle, storeMetadata } from "@/lib/site";
import { STORE_ID_HEADER } from "@/lib/storefront-api";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string; lang: string; path: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load({ params, searchParams }: Props) {
  const { token, lang, path } = await params;
  const storeId = (await headers()).get(STORE_ID_HEADER);
  const store = storeId ? await readStoreNow(storeId) : null;
  if (!store) return null;
  return { store, base: `/${token}`, answer: await loadCatalogPage(store.id, store.slug, "now", lang, `/${token}`, `/${path.join("/")}`, searchText(await searchParams)) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const found = await load(props);
  if (!found || found.answer.kind === "redirect") return {};
  if (found.answer.kind === "missing") return { title: pageTitle(found.answer.site, "notFound") };
  // No address of its own to share: a preview's link is told to nobody.
  return storeMetadata(found.answer.meta, found.answer.site, null);
}

/** The catalog's pages in a store's preview (docs/features/sites/preview.md): the same markup a visitor gets, as the catalog is now. */
export default async function PreviewCatalogPage(props: Props) {
  const found = await load(props);
  if (!found || found.answer.kind === "missing") notFound();
  const { answer, store, base } = found;
  if (answer.kind === "redirect") permanentRedirect(answer.to);
  return <LivePreview site={answer.site} slug={store.slug} page={answer.page} base={base} editorOrigins={settings().editorOrigins} catalog={answer.catalog} path={answer.path} pictures={answer.pictures} />;
}
