import { languagePrefix, placesOf } from "@orvistra/templates";
import { type CheckoutAccount, type CheckoutText, CheckoutForm } from "@/components/checkout-form";
import type { CartData } from "@/lib/cart-rules";
import { cartAddress, type Site } from "@/lib/site";
import { ORDER_PATH } from "@/lib/store-routes";
import { storefrontText } from "@/lib/storefront-text";

/**
 * The checkout as the platform draws it (docs/features/commerce/checkout.md), for a store and for
 * the demo (docs/features/sites/demo.md). `placingKey` null: nothing may be placed (the demo),
 * so the form can be filled and looked at and its buttons are off. `accountPath` null: no
 * account to sign in to.
 */
export function CheckoutView({ site, base, cart, account, accountPath, placingKey }: { site: Site; base: string; cart: CartData; account: CheckoutAccount | null; accountPath: string | null; placingKey: string | null }) {
  const { t } = storefrontText(site.language);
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
        <a href={`${base}${cartAddress(site)}`} className="underline underline-offset-4">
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
        placingKey={placingKey ?? ""}
        orderPath={`${languagePrefix(site.language, site.facts.defaultLanguage)}${ORDER_PATH}`}
        cartPath={`${base}${cartAddress(site)}`}
        account={account}
        accountPath={accountPath}
        demo={!placingKey}
        text={text}
      />
    </main>
  );
}
