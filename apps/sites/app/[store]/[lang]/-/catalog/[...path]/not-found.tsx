import { headers } from "next/headers";
import { StorePage } from "@/components/store-page";
import { readShop } from "@/lib/catalog-page";
import { readSite, readStore } from "@/lib/page-data";
import { inLanguage } from "@/lib/site";
import { PLACED_HEADER } from "@/lib/storefront-api";

/**
 * A product or a category that is not there: the store's own "not found" page, with a real 404.
 * This file is told no address, so the store and the language are read from where the proxy
 * placed the request (`/<slug>/<lang>/…`), which only the proxy can write.
 */
export default async function CatalogMissing() {
  const [, slug = "", lang = ""] = ((await headers()).get(PLACED_HEADER) ?? "").split("/");
  const store = await readStore(slug);
  if (!store) return null;
  const site = inLanguage(await readSite(store.id, "kept"), lang);
  return <StorePage site={site} page="notFound" base="" catalog={await readShop(store.id, "kept", lang, "", false)} />;
}
