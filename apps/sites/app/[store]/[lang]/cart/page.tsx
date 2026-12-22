import { notFound } from "next/navigation";
import { readCart } from "@/lib/cart";
import { CartPage as Cart } from "@orvistra/templates/view";
import { cartPageView } from "@/lib/cart-page-view";
import { CART_PROBLEMS, type CartProblem } from "@/lib/cart-rules";
import { readSite, readStore } from "@/lib/page-data";
import { inLanguage } from "@/lib/site";
import { PlatformFrame } from "@/components/platform-frame";

/** One shopper's: drawn for each visit, never kept. */
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ store: string; lang: string }>; searchParams: Promise<{ problem?: string | string[] }> };

/**
 * The shopper's cart (docs/features/commerce/checkout.md): the platform's page, in the store's
 * language and look. Every line priced now; one that can no longer be bought is shown and left
 * out. Changing a quantity or removing a line, and a discount code, are plain forms: the page has
 * no script. The discount shown is the one the API applies.
 */
export default async function CartPage({ params, searchParams }: Props) {
  const { store: slug, lang } = await params;
  const store = await readStore(slug);
  if (!store) notFound();
  const site = inLanguage(await readSite(store.id, "kept"), lang);
  const asked = [(await searchParams).problem ?? []].flat()[0];
  const problem = CART_PROBLEMS.find((known) => known === asked) as CartProblem | undefined;
  const cart = cartPageView({ site, base: "", cart: await readCart(store.id), problem, actions: true });

  return (
    <PlatformFrame storeId={store.id} how="kept" lang={lang} base="" site={site} page="cart" cart={cart}>
      <Cart cart={cart} />
    </PlatformFrame>
  );
}
