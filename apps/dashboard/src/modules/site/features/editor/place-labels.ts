import type { PageKey, PreviewPlace } from "@orvistra/templates";

/** The name of each of the store's own pages, as the editor says it (a link's target, a page of the preview). */
export const PAGE_LABEL = {
  home: "site.editor.page.home",
  about: "site.editor.page.about",
  contact: "site.editor.page.contact",
  returns: "site.editor.page.returns",
  shipping: "site.editor.page.shipping",
  privacy: "site.editor.page.privacy",
  terms: "site.editor.page.terms",
} as const satisfies Record<PageKey, string>;

/** The name of each page the preview can show (sites/editor.md, "Every page"). */
export const PLACE_LABEL = {
  ...PAGE_LABEL,
  products: "site.editor.place.products",
  category: "site.editor.place.category",
  product: "site.editor.place.product",
  search: "site.editor.place.search",
  cart: "site.editor.place.cart",
  checkout: "site.editor.place.checkout",
  notFound: "site.editor.place.notFound",
} as const satisfies Record<PreviewPlace, string>;
