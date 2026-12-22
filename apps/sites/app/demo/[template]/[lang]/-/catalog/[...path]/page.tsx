import { isTemplateKey } from "@orvistra/templates";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { LiveList } from "@/components/live-list";
import { StorePage } from "@/components/store-page";
import { loadCatalogPage, searchText } from "@/lib/catalog-page";
import { demoStoreId } from "@/lib/demo-rules";
import { settings } from "@/lib/settings";
import { LIST_API } from "@/lib/store-routes";
import { pageTitle, storeMetadata } from "@/lib/site";

/** Drawn for each visit: a list reads the address's parameters. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ template: string; lang: string; path: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load({ params, searchParams }: Props) {
  const { template, lang, path } = await params;
  if (!isTemplateKey(template)) return null;
  const base = `/${template}`;
  // Where a product's shared link leads: the same page of the demo.
  const origin = `https://demo.${settings().storesDomain}${base}`;
  return { base, answer: await loadCatalogPage(demoStoreId(template), origin, "now", lang, base, `/${path.join("/")}`, searchText(await searchParams)) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const found = await load(props);
  if (!found || found.answer.kind === "redirect") return {};
  if (found.answer.kind === "missing") return { title: pageTitle(found.answer.site, "notFound") };
  return storeMetadata(found.answer.meta, found.answer.site, null);
}

/** The sample store's catalog pages (docs/features/sites/demo.md): its products, categories, search and each product, as a store's are drawn. */
export default async function DemoCatalogPage(props: Props) {
  const found = await load(props);
  if (!found || found.answer.kind === "missing") notFound();
  const { answer, base } = found;
  if (answer.kind === "redirect") permanentRedirect(answer.to);
  // A list is taken over by the browser, asked of the demo's own list call (`/<template>/api/products`).
  if (answer.live) return <LiveList seed={answer.live} api={`${base}${LIST_API}`} page={answer.page} base={base} shop={answer.catalog} path={answer.path} pictures={answer.pictures} />;
  return <StorePage site={answer.site} page={answer.page} base={base} catalog={answer.catalog} path={answer.path} pictures={answer.pictures} />;
}
