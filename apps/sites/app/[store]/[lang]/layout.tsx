import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { StoreFooter } from "@/components/store-footer";
import { StoreRoot } from "@/components/store-root";
import { StoreShell } from "@/components/store-shell";
import { readSite, readStore } from "@/lib/page-data";
import { inLanguage, reportAddress, shopperAccountAddress } from "@/lib/site";
import "../../fonts";
import "../../globals.css";

/** Unless a page says otherwise (docs/features/sites/seo.md): the report form and anything new under a store is not listed. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Around every page of a store: the document in the page's language and the store's look, and
 * the platform's own footer, which no template draws and none can remove
 * (docs/features/sites/abuse-controls.md). Each store's language is a document of its own, so
 * `<html>` carries that language and its direction. The language is the segment the proxy wrote:
 * the store's default one for an address with no language in it.
 */
export default async function StoreLayout({ children, params }: { children: ReactNode; params: Promise<{ store: string; lang: string }> }) {
  const { store: slug, lang } = await params;
  const store = await readStore(slug);
  if (!store) notFound();
  const site = inLanguage(await readSite(store.id, "kept"), lang);
  return (
    <StoreShell site={site}>
      <StoreRoot site={site} slug={store.slug}>
        {children}
        <StoreFooter language={site.language} reportHref={reportAddress(site)} accountHref={shopperAccountAddress(site)} />
      </StoreRoot>
    </StoreShell>
  );
}
