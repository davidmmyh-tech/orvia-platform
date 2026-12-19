import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { StoreShell } from "@/components/store-shell";
import { readSite } from "@/lib/page-data";
import { inLanguage } from "@/lib/site";
import { STORE_ID_HEADER } from "@/lib/storefront-api";
import "../../../fonts";
import "../../../globals.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * A preview's document (docs/features/sites/preview.md), in the page's language and direction.
 * The store comes from the header the proxy wrote; the token in the path is never used to find it.
 * Everything inside is the page's: it is drawn again in the browser while the store is edited.
 */
export default async function PreviewLayout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const storeId = (await headers()).get(STORE_ID_HEADER);
  if (!storeId) notFound();
  return <StoreShell site={inLanguage(await readSite(storeId, "now"), (await params).lang)}>{children}</StoreShell>;
}
