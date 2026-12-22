import { isTemplateKey } from "@orvistra/templates";
import { notFound } from "next/navigation";
import { CheckoutView } from "@/components/checkout-view";
import { demoCart } from "@/lib/demo/demo-reads";
import { demoStoreId } from "@/lib/demo-rules";
import { readSite } from "@/lib/page-data";
import { inLanguage } from "@/lib/site";
import { PlatformFrame } from "@/components/platform-frame";

type Props = { params: Promise<{ template: string; lang: string }> };

/** The sample checkout (docs/features/sites/demo.md): the form can be filled and looked at; nothing is priced again and nothing is placed. */
export default async function DemoCheckoutPage({ params }: Props) {
  const { template, lang } = await params;
  if (!isTemplateKey(template)) notFound();
  const site = inLanguage(await readSite(demoStoreId(template), "now"), lang);
  return (
    <PlatformFrame storeId={demoStoreId(template)} how="now" lang={lang} base={`/${template}`} site={site} page="checkout">
      <CheckoutView site={site} base={`/${template}`} cart={demoCart(template)} account={null} accountPath={null} placingKey={null} />
    </PlatformFrame>
  );
}
