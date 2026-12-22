import type { ShownPicture } from "./view-types.ts";

/**
 * The shopper's cart as a template is handed it (docs/features/commerce/checkout.md, "The cart
 * page"). The platform owns the cart: its rules, its prices, its words and its forms. It hands the
 * page everything ready (texts in the page's language, money written, addresses made, every
 * sentence whole), so a template only places it in its own look, with the kit's forms
 * (`cart-parts.tsx`), which every template shares. A template that draws no cart of its own gets
 * the kit's plain `CartPage`.
 */
export interface CartLineView {
  id: string;
  title: string;
  /** The product's page. */
  href: string;
  picture: ShownPicture | null;
  /** Its choices and the shopper's answers, each one line ("Size: 50 ml"). */
  details: string[];
  /** What changed since it was added (no longer available, fewer left), or null. */
  note: string | null;
  /** No longer available: shown, left out of the order, with no quantity and no price. */
  gone: boolean;
  quantity: number;
  /** The line's total, written; empty for one that is gone. */
  total: string;
  /** The quantity field's name for a screen reader ("Quantity of Dusk"). */
  quantityLabel: string;
  /** The remove button's name for a screen reader ("Remove Dusk"). */
  removeLabel: string;
}

export interface CartWords {
  title: string;
  empty: string;
  emptyLink: string;
  loadFailed: string;
  retry: string;
  update: string;
  remove: string;
  subtotal: string;
  codeLabel: string;
  codeApply: string;
  codeRemove: string;
  checkout: string;
  continue: string;
}

export interface CartPageView {
  /** `failed`: it could not be read (say so, with a way to try again); `empty`; `filled`. */
  state: "failed" | "empty" | "filled";
  words: CartWords;
  /** This page, where each form sends the shopper back. */
  here: string;
  /** Where every form of the cart posts. */
  action: string;
  /** Whether its forms may be sent. Off in the demo and a preview: shown, and switched off. */
  actions: boolean;
  /** What went wrong with the last change, whole, or null. */
  problem: string | null;
  lines: CartLineView[];
  /** How many items, every line's quantity added. */
  count: number;
  subtotal: string;
  /** The one discount applied: its line ("Discount · SAVE10") and what it takes off, written. */
  discount: { label: string; amount: string } | null;
  /** The code the shopper added: what it does, whole; null with none (the field to type one is shown). */
  code: { note: string } | null;
  /** The checkout, or null where nothing can be ordered: then `blocked` says why. */
  checkoutHref: string | null;
  blocked: string | null;
  /** Under the subtotal while the checkout is open ("Shipping is chosen at checkout"). */
  shippingNote: string | null;
  productsHref: string;
}

/** The most of one line the quantity field offers: the API's own bound (`CHECKOUT_BOUNDS.quantity`). */
export const CART_QUANTITY_MAX = 99;
/** The longest code the field takes: the API's own bound. */
export const CART_CODE_MAX = 32;
