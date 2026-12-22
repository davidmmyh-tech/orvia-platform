import { isTemplateKey } from "@orvistra/templates";
import { notFound } from "next/navigation";
import { CartPage as Cart } from "@orvistra/templates/view";
import { cartPageView } from "@/lib/cart-page-view";
import { demoCart } from "@/lib/demo/demo-reads";
import { demoStoreId } from "@/lib/demo-rules";
import { readSite } from "@/lib/page-data";
import { inLanguage } from "@/lib/site";
import { PlatformFrame } from "@/components/platform-frame";

type Props = { params: Promise<{ template: string; lang: string }> };

/** The sample cart (docs/features/sites/demo.md): already filled, drawn as a store's cart is, with its forms switched off. */
export default async function DemoCartPage({ params }: Props) {
  const { template, lang } = await params;
  if (!isTemplateKey(template)) notFound();
  const site = inLanguage(await readSite(demoStoreId(template), "now"), lang);
  const cart = cartPageView({ site, base: `/${template}`, cart: demoCart(template), problem: undefined, actions: false });
  return (
    <PlatformFrame storeId={demoStoreId(template)} how="now" lang={lang} base={`/${template}`} site={site} page="cart" cart={cart}>
      <Cart cart={cart} />
    </PlatformFrame>
  );
}
