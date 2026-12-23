import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { chatBubbleFor } from "@/components/chat-bubble-for";
import { StoreFooter } from "@/components/store-footer";
import { StoreRoot } from "@/components/store-root";
import { StoreShell } from "@/components/store-shell";
import { readChatBubble, readSite, readStore } from "@/lib/page-data";
import { inLanguage, reportAddress, shopperAccountAddress } from "@/lib/site";
import "../../fonts";
import "../../globals.css";

/** Unless a page says otherwise (docs/features/sites/seo.md): the report form and anything new under a store is not listed. */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Around every page of a store: the document in the page's language and the store's look, and
 * the platform's own footer and, when the store has it on, its chat bubble, which no template draws and none can remove
 * (docs/features/sites/abuse-controls.md). Each store's language is a document of its own, so
 * `<html>` carries that language and its direction. The language is the segment the proxy wrote:
 * the store's default one for an address with no language in it.
 */
export default async function StoreLayout({ children, params }: { children: ReactNode; params: Promise<{ store: string; lang: string }> }) {
  const { store: slug, lang } = await params;
  const store = await readStore(slug);
  if (!store) notFound();
  const [site, bubble] = await Promise.all([readSite(store.id, "kept").then((read) => inLanguage(read, lang)), readChatBubble(store.id)]);
  return (
    <StoreShell site={site}>
      <StoreRoot site={site} slug={store.slug}>
        {children}
        <StoreFooter language={site.language} reportHref={reportAddress(site)} accountHref={shopperAccountAddress(site)} />
        {/* The live chat, when the store has it on (messages.md): the platform's, like the footer. */}
        {bubble && chatBubbleFor(site, bubble)}
      </StoreRoot>
    </StoreShell>
  );
}
