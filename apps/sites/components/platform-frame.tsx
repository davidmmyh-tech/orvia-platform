import "server-only";
import type { PlatformPage } from "@orvistra/templates";
import type { CartPageView } from "@orvistra/templates/view";
import type { ReactNode } from "react";
import { readShop } from "@/lib/catalog-page";
import type { Site } from "@/lib/site";
import { StorePage } from "./store-page";

/**
 * One of the platform's own pages (the cart, the checkout, a shopper's account, an order) inside
 * the store's template: its header with the menu, the search and the cart, then the page, then
 * its footer, as on every other page of the store (docs/features/sites/templates.md). The page
 * itself is the platform's, whole; the template only places it, except the cart, which a template
 * may draw itself from `cart` (docs/features/commerce/checkout.md, "The cart page").
 */
export async function PlatformFrame({ storeId, how, lang, base, site, page, cart, children }: { storeId: string; how: "kept" | "now"; lang: string; base: string; site: Site; page: PlatformPage; cart?: CartPageView; children: ReactNode }) {
  const catalog = await readShop(storeId, how, lang, base, false);
  return <StorePage site={site} page={page} base={base} catalog={catalog} platform={children} cart={cart ?? null} />;
}
