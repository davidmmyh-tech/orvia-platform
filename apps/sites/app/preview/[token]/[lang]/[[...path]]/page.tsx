import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { LivePreview } from "@/components/live-preview";
import { contactFormFor } from "@/components/contact-form-for";
import { previewExtras } from "@/lib/preview-extras";
import { readShop } from "@/lib/catalog-page";
import { readSite, readStoreNow } from "@/lib/page-data";
import { settings } from "@/lib/settings";
import { inLanguage, pageAt, pageMeta, storeMetadata } from "@/lib/site";
import { storeOrigin } from "@/lib/seo";
import { STORE_ID_HEADER } from "@/lib/storefront-api";

/** A preview is rendered for each visit and never kept: it shows the store as it is now. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string; lang: string; path?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token, lang, path } = await params;
  const storeId = (await headers()).get(STORE_ID_HEADER);
  if (!storeId) return {};
  const site = inLanguage(await readSite(storeId, "now"), lang);
  // No address of its own to share: a preview's link is told to nobody.
  return storeMetadata(pageMeta(site, pageAt(path), `/${token}`), site, null);
}

/**
 * Every page of a store in its preview (docs/features/sites/preview.md): the same markup a
 * visitor gets, whether or not the store is published, marked as a preview. The token is only
 * written into the page's own links and pictures, which stay inside the preview. The page is
 * handed to the browser to draw again, so the editor's changes show in place
 * (docs/features/sites/editor.md).
 */
export default async function PreviewPage({ params }: Props) {
  const { token, lang, path } = await params;
  const storeId = (await headers()).get(STORE_ID_HEADER);
  const store = storeId ? await readStoreNow(storeId) : null;
  if (!store) notFound();
  const page = pageAt(path);
  const site = inLanguage(await readSite(store.id, "now"), lang);
  return <LivePreview site={site} slug={store.slug} page={page} base={`/${token}`} editorOrigins={settings().editorOrigins} {...await previewExtras(store.id, site)} contact={page === "contact" ? contactFormFor(site, null) : null} catalog={await readShop(store.id, "now", lang, `/${token}`, page === "home", storeOrigin(store, settings().storesDomain))} />;
}
