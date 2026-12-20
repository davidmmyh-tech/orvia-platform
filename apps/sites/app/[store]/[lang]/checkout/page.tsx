import { randomBytes } from "node:crypto";
import { languagePrefix, placesOf, textIn } from "@orvistra/templates";
import { notFound, redirect } from "next/navigation";
import { type CheckoutAccount, type CheckoutText, CheckoutForm } from "@/components/checkout-form";
import { addressText } from "@/lib/account-rules";
import { readAccount, readCart } from "@/lib/cart";
import { readSite, readStore } from "@/lib/page-data";
import { accountAddress, cartAddress, inLanguage } from "@/lib/site";
import { ORDER_PATH } from "@/lib/store-routes";
import { storefrontText } from "@/lib/storefront-text";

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
  const { t } = storefrontText(site.language);
  const cart = await readCart(store.id);
  if (cart === "failed" || cart.blocked !== null) redirect(cartAddress(site));
  // A guest, or an account that could not be read: the form is the guest's, which still places the order.
  const read = await readAccount(store.id);
  const say = (value: { en: string; ar: string }) => textIn(value, site.language, site.facts.defaultLanguage);
  const account: CheckoutAccount | null = read && read !== "failed" ? { email: read.email, addresses: read.addresses.map((saved) => ({ id: saved.id, label: addressText(saved.address, say), input: saved.input })) } : null;
  const country = site.facts.country;
  const text: CheckoutText = {
    contact: t("storefront.checkout.contact"),
    name: t("storefront.checkout.name"),
    phone: t("storefront.checkout.phone"),
    phoneHint: t(country === "EG" ? "storefront.checkout.phone.hint.eg" : "storefront.checkout.phone.hint"),
    email: t("storefront.checkout.email"),
    emailHint: t("storefront.checkout.email.hint"),
    address: t("storefront.checkout.address"),
    governorate: t("storefront.checkout.governorate"),
    governorateChoose: t("storefront.checkout.governorate.choose"),
    area: t("storefront.checkout.area"),
    areaChoose: t("storefront.checkout.area.choose"),
    areaOther: t("storefront.checkout.area.other"),
    areaText: t("storefront.checkout.areaText"),
    city: t("storefront.checkout.city"),
    line: t("storefront.checkout.line"),
    way: t("storefront.checkout.way"),
    wayNone: t("storefront.checkout.way.none"),
    // Filled by the form with the way's own address.
    pickupAt: t("storefront.checkout.way.pickupAt", { address: "{address}" }),
    note: t("storefront.checkout.note"),
    summary: t("storefront.checkout.summary"),
    subtotal: t("storefront.cart.subtotal"),
    discount: t("storefront.cart.discount"),
    shipping: t("storefront.checkout.shipping"),
    total: t("storefront.checkout.total"),
    free: t("storefront.checkout.free"),
    cash: t("storefront.checkout.cash"),
    pay: t("storefront.checkout.pay"),
    payCash: t("storefront.checkout.pay.cash"),
    payOnline: t("storefront.checkout.pay.online"),
    payOnlineNote: t("storefront.checkout.pay.online.note"),
    payTest: t("storefront.checkout.pay.test"),
    payUnavailable: t("storefront.checkout.pay.unavailable"),
    place: t("storefront.checkout.place"),
    chat: t("storefront.checkout.chat"),
    required: t("storefront.checkout.problem.required"),
    phoneInvalid: t("storefront.checkout.problem.phone"),
    emailInvalid: t("storefront.checkout.problem.email"),
    tooLong: t("storefront.checkout.problem.tooLong"),
    unknown: t("storefront.checkout.problem.unknown"),
    wayRequired: t("storefront.checkout.problem.way"),
    totalChanged: t("storefront.checkout.totalChanged"),
    wayGone: t("storefront.checkout.wayGone"),
    discountGone: t("storefront.checkout.discountGone"),
    discountUsed: t("storefront.checkout.discountUsed"),
    failed: t("storefront.checkout.failed"),
    tooMany: t("storefront.checkout.tooMany"),
    saved: t("storefront.checkout.saved"),
    savedChoose: t("storefront.checkout.saved.choose"),
    saveAddress: t("storefront.checkout.saveAddress"),
    signIn: t("storefront.checkout.signIn"),
  };
  return (
    <main id="main" className="platform-page mx-auto w-full max-w-2xl flex-1 px-5 py-14 sm:px-8">
      <p>
        <a href={cartAddress(site)} className="underline underline-offset-4">
          {t("storefront.checkout.back")}
        </a>
      </p>
      <h1 className="mt-4 font-s-heading text-3xl font-semibold tracking-tight">{t("storefront.checkout.title")}</h1>
      <CheckoutForm
        start={cart}
        country={country}
        language={site.language}
        defaultLanguage={site.facts.defaultLanguage}
        places={placesOf(country)}
        // A fresh key for each visit to this page: pressing twice, or sending again after a failure, places one order.
        placingKey={randomBytes(24).toString("base64url")}
        orderPath={`${languagePrefix(site.language, site.facts.defaultLanguage)}${ORDER_PATH}`}
        cartPath={cartAddress(site)}
        account={account}
        accountPath={accountAddress(site)}
        text={text}
      />
    </main>
  );
}
