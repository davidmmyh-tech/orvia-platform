import type { CatalogPage, PageKey } from "@orvistra/templates";
import { views } from "@orvistra/templates/view";
import { type PageExtra, type Site, viewProps } from "@/lib/site";

/** One page of a store, drawn by its template from what the store keeps. */
export function StorePage({ site, page, base, ...extra }: { site: Site; page: PageKey | CatalogPage | "notFound"; base: string } & PageExtra) {
  const { Page } = views[site.template];
  return <Page {...viewProps(site, page, base, extra)} />;
}
