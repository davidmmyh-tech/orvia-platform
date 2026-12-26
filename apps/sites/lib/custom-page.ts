/** A store's custom page as one visit asks for it (docs/features/sites/custom-pages.md). Server only. */
import "server-only";
import { customPagePath, customSlugOf, textIn } from "@orvistra/templates";
import { cache } from "react";
import { type CatalogPageAnswer, contextOf } from "./catalog-page";
import { pictureFactsOf, shopView } from "./catalog-view";
import { customPageView } from "./custom-page-view";
import { readCustomPage } from "./page-data";
import { catalogMeta, type Site, usesOf, withoutCopies } from "./site";

/** Null: the path is no custom page's. Asked once for one visit: the page and its metadata share the answer. */
export const loadCustomPage = cache(async (storeId: string, how: "kept" | "now", lang: string, base: string, pathname: string): Promise<CatalogPageAnswer | null> => {
  const slug = customSlugOf(pathname);
  if (slug === null) return null;
  const [context, data] = await Promise.all([contextOf(storeId, how, lang, base), readCustomPage(storeId, how, slug)]);
  const site = context.site as Site;
  const catalog = shopView(context, null, 0);
  // A template with no custom pages has none of them: the address is "not found".
  if (!data || !usesOf(site).customPages) return { kind: "missing", site, catalog };
  const path = customPagePath(slug);
  const pictures = pictureFactsOf(data.pictureFacts, context.copies);
  // A video's copy is named like a picture's: only where this page may show copies.
  const videos = context.copies ? (data.videoFacts ?? {}) : withoutCopies(data.videoFacts ?? {});
  const custom = customPageView(context, { ...data, pictureFacts: pictures, videoFacts: videos });
  const description = textIn(data.description, site.language, site.facts.defaultLanguage) || null;
  return { kind: "page", site, page: "custom", path, catalog, custom, pictures, meta: catalogMeta(site, base, { title: custom.title, description, path, canonical: path, listed: data.listed }), data: [] };
});
