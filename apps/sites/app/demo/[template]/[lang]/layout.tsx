import { isTemplateKey } from "@orvistra/templates";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { DemoBanner } from "@/components/demo-banner";
import { StoreFooter } from "@/components/store-footer";
import { StoreRoot } from "@/components/store-root";
import { StoreShell } from "@/components/store-shell";
import { demoStoreId } from "@/lib/demo-rules";
import { readSite } from "@/lib/page-data";
import { inLanguage } from "@/lib/site";
import "../../../fonts";
import "../../../globals.css";

/** The demo is never listed (docs/features/sites/demo.md). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Around every page of the sample store in one template (docs/features/sites/demo.md): the
 * same document, look and platform footer as a store's, with the demo's banner first. Nothing
 * here is reported or signed in to, so the footer has neither link.
 */
export default async function DemoLayout({ children, params }: { children: ReactNode; params: Promise<{ template: string; lang: string }> }) {
  const { template, lang } = await params;
  if (!isTemplateKey(template)) notFound();
  const site = inLanguage(await readSite(demoStoreId(template), "now"), lang);
  return (
    <StoreShell site={site}>
      <StoreRoot site={site} slug={`demo-${template}`} banner={<DemoBanner site={site} template={template} />}>
        {children}
        <StoreFooter language={site.language} reportHref={null} accountHref={null} />
      </StoreRoot>
    </StoreShell>
  );
}
