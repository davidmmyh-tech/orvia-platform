import type { PageKey } from "@orvia/templates";
import { views } from "@orvia/templates/view";
import { type Site, viewProps } from "@/lib/site";

/** One page of a store, drawn by its template from what the store keeps. */
export function StorePage({ site, page, base }: { site: Site; page: PageKey | "notFound"; base: string }) {
  const { Page } = views[site.template];
  return <Page {...viewProps(site, page, base)} />;
}
