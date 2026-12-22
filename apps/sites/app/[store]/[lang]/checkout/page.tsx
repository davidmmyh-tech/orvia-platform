import { randomBytes } from "node:crypto";
import { textIn } from "@orvistra/templates";
import { notFound, redirect } from "next/navigation";
import type { CheckoutAccount } from "@/components/checkout-form";
import { CheckoutView } from "@/components/checkout-view";
import { addressText } from "@/lib/account-rules";
import { readAccount, readCart } from "@/lib/cart";
import { readSite, readStore } from "@/lib/page-data";
import { cartAddress, inLanguage, shopperAccountAddress, usesOf } from "@/lib/site";
import { PlatformFrame } from "@/components/platform-frame";

/** One shopper's: drawn for each visit, never kept. */
export const dynamic = "force-dynamic";

/**
 * The checkout (docs/features/commerce/checkout.md): the shopper's details, where the order goes
 * and how, then the total the API works out. A cart that cannot be ordered goes back to the cart,
 * which says why. Cash on delivery is the one way to pay.
 */
export default async function CheckoutPage({ params }: { params: Promise<{ store: string; lang: string }> }) {
  const { store: slug, lang } = await params;
  const store = await readStore(slug);
  if (!store) notFound();
  const site = inLanguage(await readSite(store.id, "kept"), lang);
  const cart = await readCart(store.id);
  if (cart === "failed" || cart.blocked !== null) redirect(cartAddress(site));
  // A guest, or an account that could not be read: the form is the guest's, which still places the order.
  const read = usesOf(site).accounts ? await readAccount(store.id) : null;
  const say = (value: { en: string; ar: string }) => textIn(value, site.language, site.facts.defaultLanguage);
  const account: CheckoutAccount | null = read && read !== "failed" ? { email: read.email, addresses: read.addresses.map((saved) => ({ id: saved.id, label: addressText(saved.address, say), input: saved.input })) } : null;
  // A fresh key for each visit to this page: pressing twice, or sending again after a failure, places one order.
  return (
    <PlatformFrame storeId={store.id} how="kept" lang={lang} base="" site={site} page="checkout">
      <CheckoutView site={site} base="" cart={cart} account={account} accountPath={shopperAccountAddress(site)} placingKey={randomBytes(24).toString("base64url")} />
    </PlatformFrame>
  );
}
