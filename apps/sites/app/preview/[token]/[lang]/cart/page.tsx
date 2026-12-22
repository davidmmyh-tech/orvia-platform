import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { CartPage as Cart } from "@orvistra/templates/view";
import { cartPageView } from "@/lib/cart-page-view";
import { LivePreview } from "@/components/live-preview";
import { readShop } from "@/lib/catalog-page";
import { demoCart } from "@/lib/demo/demo-reads";
import { readSite, readStoreNow } from "@/lib/page-data";
import { previewExtras } from "@/lib/preview-extras";
import { settings } from "@/lib/settings";
import { inLanguage } from "@/lib/site";
import { STORE_ID_HEADER } from "@/lib/storefront-api";

/** A preview is rendered for each visit and never kept. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ token: string; lang: string }> };

/**
 * The cart in a store's preview (docs/features/sites/editor.md, "Every page"): drawn as a
 * visitor's is, inside the store's header and footer, so it can be seen while the look is edited.
 * Its lines are the template's sample cart, its forms switched off.
 */
export default async function PreviewCartPage({ params }: Props) {
  const { token, lang } = await params;
  const storeId = (await headers()).get(STORE_ID_HEADER);
  const store = storeId ? await readStoreNow(storeId) : null;
  if (!store) notFound();
  const site = inLanguage(await readSite(store.id, "now"), lang);
  const base = `/${token}`;
  const cart = cartPageView({ site, base, cart: demoCart(site.template), problem: undefined, actions: false });
  return (
    <LivePreview
      site={site}
      slug={store.slug}
      page="cart"
      base={base}
      editorOrigins={settings().editorOrigins}
      {...await previewExtras(store.id, site)}
      catalog={await readShop(store.id, "now", lang, base, false)}
      platform={<Cart cart={cart} />}
      cart={cart}
    />
  );
}
