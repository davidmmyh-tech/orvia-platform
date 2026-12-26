/** Public surface of the catalog module. Other code imports only from here. */
export { catalogMessages } from "./messages";
export { catalogRoutes } from "./routes";
/** What a store sells, for a page that lets a person choose from it (the page editor). */
export { localText } from "./shared/catalog-rules";
/** An address picked from the checkout's own places: the one set of fields for it, for any form that holds an address. */
export { AddressFields } from "./shared/address-fields";
export { categoriesQuery, draftsQuery, productQuery, productsQuery } from "./shared/catalog-queries";
export { discountsQuery } from "./shared/discounts-queries";
export { OrdersBadge } from "./shared/orders-badge";
/** Its part on a workspace's home. */
export { StoreWeek } from "./features/home/store-week";
export { useDraftsWaiting } from "./features/home/use-drafts-waiting";
/** A drafted product as a card of the chat, answered there. */
export { DraftReviewCard } from "./features/drafts/draft-review-card";
/** Told on every page of a workspace: the Store manager's drafts as they move. */
export { DraftToasts } from "./features/notices/draft-toasts";
