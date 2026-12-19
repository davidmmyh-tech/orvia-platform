import type { PageKey } from "@orvistra/templates";
import { views } from "@orvistra/templates/view";
import { type Site, viewProps } from "@/lib/site";

/** One page of a store, drawn by its template from what the store keeps. */
export function StorePage({ site, page, base }: { site: Site; page: PageKey | "notFound"; base: string }) {
  const { Page } = views[site.template];
  return <Page {...viewProps(site, page, base)} />;
}
