import { essentialView } from "./essential/view/index.tsx";
import { shelfView } from "./shelf/view/index.tsx";
import type { TemplateView } from "./kit/view-types.ts";
import type { TemplateKey } from "./index.ts";

/**
 * Every template's markup, by its key. Only the stores app loads this: the API and the dashboard
 * work with a template's settings and never its pages.
 */
export type { BuyerQuestionView, CatalogLinkView, CatalogListView, CatalogView, ProductBuyView, ProductCardView, ProductOptionView, ProductView } from "./kit/catalog.ts";
export { RichTextView } from "./kit/rich-text-view.tsx";
export { type CustomPageView, type PageBlockView, STORE_TEXT_KEYS, type ShownPicture, type StoreTextKey, type TemplateView, type ViewProps } from "./kit/view-types.ts";

// Each template's settings are its own shape; whoever picks a view by key has read that template's settings.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the one place two templates' shapes meet
export const views: Record<TemplateKey, TemplateView<any>> = { essential: essentialView, shelf: shelfView };
