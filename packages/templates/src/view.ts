import { essentialView } from "./essential/view/index.tsx";
import { showcaseView } from "./showcase/view/index.tsx";
import { horizonView } from "./horizon/view/index.tsx";
import { premiereView } from "./premiere/view/index.tsx";
import { bazaarView } from "./bazaar/view/index.tsx";
import type { TemplateView } from "./kit/view-types.ts";
import type { TemplateKey } from "./index.ts";

/**
 * Every template's markup, by its key. Only the stores app loads this: the API and the dashboard
 * work with a template's settings and never its pages.
 */
export type { BuyerQuestionView, CatalogLinkView, CatalogListView, CatalogView, ProductBuyView, ProductCardView, ProductOptionView, ProductPickView, ProductView, ShelfView } from "./kit/catalog.ts";
export { type ShopLink, type ShopLinkKey, SHOP_LINK_KEYS, shopLinks } from "./kit/shop-links.ts";
export { CART_CODE_MAX, CART_QUANTITY_MAX, type CartLineView, type CartPageView, type CartWords } from "./kit/cart.ts";
export { CartCodeForm, CartForms, CartPage, CartQuantityForm, CartRemoveForm } from "./kit/cart-parts.tsx";
export { RichTextView } from "./kit/rich-text-view.tsx";
export { CONTACT_BOUNDS, CONTACT_KINDS, type ContactFormView, type ContactKind, type ContactProblem, type ContactSource, type ContactWords, problemsFromApi, reachProblems } from "./kit/contact.ts";
export { ContactForm } from "./kit/contact-form.tsx";
export { ProductModel } from "./kit/motion/product-model.tsx";
export { StoreVideo } from "./kit/motion/store-video.tsx";
export { addInPlace } from "./kit/add-words.ts";
export { AddInPlace } from "./kit/motion/add-in-place.tsx";
export { CartCount } from "./kit/motion/cart-count.tsx";
export { SmoothScroll } from "./kit/motion/smooth-scroll.tsx";
export { ScrollFilm } from "./kit/motion/scroll-film.tsx";
export { Rail } from "./kit/motion/rail.tsx";
export { TopBar } from "./kit/motion/top-bar.tsx";
export { ScrollScene } from "./kit/motion/scroll-scene.tsx";
export { type CustomPageView, type MenuItem, type PageBlockView, STORE_TEXT_KEYS, type ShownModel, type ShownPicture, type ShownVideo, type StoreTextKey, type TemplateView, type ViewProps } from "./kit/view-types.ts";

// Each template's settings are its own shape; whoever picks a view by key has read that template's settings.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the one place two templates' shapes meet
export const views: Record<TemplateKey, TemplateView<any>> = { essential: essentialView, showcase: showcaseView, horizon: horizonView, premiere: premiereView, bazaar: bazaarView };
