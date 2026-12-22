import { headers } from "next/headers";
import { LivePreview } from "@/components/live-preview";
import { previewExtras } from "@/lib/preview-extras";
import { readShop } from "@/lib/catalog-page";
import { readSite, readStoreNow } from "@/lib/page-data";
import { settings } from "@/lib/settings";
import { inLanguage } from "@/lib/site";
import { PLACED_HEADER, STORE_ID_HEADER } from "@/lib/storefront-api";

/** A product or a category that is not there, in a preview: the store's own "not found" page. The token and the language are read from where the proxy placed the request (`/preview/<token>/<lang>/…`). */
export default async function PreviewCatalogMissing() {
  const asked = await headers();
  const [, , token = "", lang = ""] = (asked.get(PLACED_HEADER) ?? "").split("/");
  const storeId = asked.get(STORE_ID_HEADER);
  const store = storeId ? await readStoreNow(storeId) : null;
  if (!store) return null;
  const site = inLanguage(await readSite(store.id, "now"), lang);
  return <LivePreview site={site} slug={store.slug} page="notFound" base={`/${token}`} editorOrigins={settings().editorOrigins} {...await previewExtras(store.id, site)} catalog={await readShop(store.id, "now", lang, `/${token}`, false)} />;
}
