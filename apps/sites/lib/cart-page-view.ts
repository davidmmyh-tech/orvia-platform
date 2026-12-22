import { formatMoney, textIn } from "@orvistra/templates";
import type { CartPageView } from "@orvistra/templates/view";
import { type CartData, type CartProblem, discountLine } from "./cart-rules";
import { CART_ACTION, catalogAddress, pictureFactsOf } from "./catalog-view";
import { shownPicture } from "./picture-addresses";
import { settings } from "./settings";
import { cartAddress, checkoutAddress, productsAddress, type Site } from "./site";
import { storefrontText } from "./storefront-text";

/**
 * The shopper's cart as the store's template is handed it (docs/features/commerce/checkout.md,
 * "The cart page"): every word in the page's language, every amount written, every address made.
 * For a store and for the demo and a preview (docs/features/sites/demo.md). `base`: what comes
 * before the store's own paths. `actions`: whether its forms may be sent; in the demo and a
 * preview they are shown and switched off, and its links still lead on.
 */
export function cartPageView({ site, base, cart, problem, actions }: { site: Site; base: string; cart: CartData | "failed"; problem: CartProblem | undefined; actions: boolean }): CartPageView {
  const { t } = storefrontText(site.language);
  const say = (text: { en: string; ar: string }) => textIn(text, site.language, site.facts.defaultLanguage);
  const words = {
    title: t("storefront.cart.title"),
    empty: t("storefront.cart.empty"),
    emptyLink: t("storefront.cart.empty.link"),
    loadFailed: t("storefront.cart.loadFailed"),
    retry: t("storefront.cart.retry"),
    update: t("storefront.cart.update"),
    remove: t("storefront.cart.remove"),
    subtotal: t("storefront.cart.subtotal"),
    codeLabel: t("storefront.cart.code.label"),
    codeApply: t("storefront.cart.code.apply"),
    codeRemove: t("storefront.cart.code.remove"),
    checkout: t("storefront.cart.checkout"),
    continue: t("storefront.cart.continue"),
  };
  const here = `${base}${cartAddress(site)}`;
  const shell = { words, here, action: CART_ACTION, actions, productsHref: productsAddress(base, site) };
  if (cart === "failed") return { ...shell, state: "failed", problem: null, lines: [], count: 0, subtotal: "", discount: null, code: null, checkoutHref: null, blocked: null, shippingNote: null };

  const money = (amount: number) => (cart.currency ? formatMoney(amount, cart.currency, cart.minorUnits, site.language, site.facts.country) : "");
  const pictures = pictureFactsOf(cart.pictureFacts, actions && settings().publicFilesDir !== null);
  const open = cart.blocked === null || cart.blocked === "empty";
  return {
    ...shell,
    state: cart.lines.length === 0 ? "empty" : "filled",
    problem: problem ? t(`storefront.cart.problem.${problem}`) : null,
    lines: cart.lines.map((line) => {
      const title = say(line.title);
      const gone = line.state === "unavailable";
      return {
        id: line.id,
        title,
        href: catalogAddress({ base, site }, { page: "product", slug: line.productSlug, key: line.productKey }),
        picture: line.picture && Object.hasOwn(pictures, line.picture) ? shownPicture(base, line.picture, pictures[line.picture]!) : null,
        details: [...line.options.map((option) => `${say(option.name)}: ${say(option.value)}`), ...line.answers.map((answer) => `${say(answer.label)}: ${answer.answer}`)],
        note: gone ? t("storefront.cart.line.unavailable") : line.state === "fewer_left" ? t("storefront.cart.line.fewer", { count: line.counted }) : null,
        gone,
        quantity: line.quantity,
        total: gone ? "" : money(line.lineTotal),
        quantityLabel: t("storefront.cart.quantityOf", { title }),
        removeLabel: t("storefront.cart.removeNamed", { title }),
      };
    }),
    count: cart.count,
    subtotal: money(cart.subtotal),
    discount: cart.discount ? { label: discountLine(t("storefront.cart.discount"), cart.discount, say), amount: money(-cart.discount.amount) } : null,
    code: cart.code ? { note: t(`storefront.cart.code.${cart.code.state}`, { code: cart.code.code, amount: cart.code.minimumSubtotal === null ? "" : money(cart.code.minimumSubtotal) }) } : null,
    checkoutHref: open ? `${base}${checkoutAddress(site)}` : null,
    blocked: cart.blocked === "no_way" ? t("storefront.cart.noWay") : cart.blocked === "nothing_available" ? t("storefront.cart.nothing") : null,
    shippingNote: open ? t("storefront.cart.shippingLater") : null,
  };
}
