import { isTemplateKey } from "@orvistra/templates";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { contactFormFor } from "@/components/contact-form-for";
import { StorePage } from "@/components/store-page";
import { readShop } from "@/lib/catalog-page";
import { demoStoreId } from "@/lib/demo-rules";
import { readSite } from "@/lib/page-data";
import { settings } from "@/lib/settings";
import { inLanguage, pageAt, pageMeta, storeMetadata } from "@/lib/site";

type Props = { params: Promise<{ template: string; lang: string; path?: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { template, lang, path } = await params;
  if (!isTemplateKey(template)) return {};
  const site = inLanguage(await readSite(demoStoreId(template), "now"), lang);
  // No address of its own to share, and never listed.
  return storeMetadata(pageMeta(site, pageAt(path), `/${template}`), site, null);
}

/** Every page of the sample store its template draws (docs/features/sites/demo.md), under the template's own address. Read from code: it is the same for every visit. */
export default async function DemoPage({ params }: Props) {
  const { template, lang, path } = await params;
  if (!isTemplateKey(template)) notFound();
  const storeId = demoStoreId(template);
  const site = inLanguage(await readSite(storeId, "now"), lang);
  const page = pageAt(path);
  const base = `/${template}`;
  return <StorePage site={site} page={page} base={base} contact={page === "contact" ? contactFormFor(site, null) : null} catalog={await readShop(storeId, "now", lang, base, page === "home", `https://demo.${settings().storesDomain}${base}`)} />;
}
