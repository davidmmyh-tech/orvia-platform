import { headers } from "next/headers";
import { isTemplateKey } from "@orvistra/templates";
import { StorePage } from "@/components/store-page";
import { readShop } from "@/lib/catalog-page";
import { demoStoreId } from "@/lib/demo-rules";
import { readSite } from "@/lib/page-data";
import { inLanguage } from "@/lib/site";
import { PLACED_HEADER } from "@/lib/storefront-api";

/**
 * A sample product or category that is not there: the template's own "not found" page, with a
 * real 404. Told no address, so the template and the language are read from where the proxy
 * placed the request (`/demo/<template>/<lang>/…`).
 */
export default async function DemoCatalogMissing() {
  const [, , template = "", lang = ""] = ((await headers()).get(PLACED_HEADER) ?? "").split("/");
  if (!isTemplateKey(template)) return null;
  const storeId = demoStoreId(template);
  const site = inLanguage(await readSite(storeId, "now"), lang);
  return <StorePage site={site} page="notFound" base={`/${template}`} catalog={await readShop(storeId, "now", lang, `/${template}`, false)} />;
}
