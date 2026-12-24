/** Public surface of the catalog module. Other code imports only from here. */
export { catalogMessages } from "./messages";
export { catalogRoutes } from "./routes";
/** What a store sells, for a page that lets a person choose from it (the page editor). */
export { localText } from "./shared/catalog-rules";
export { categoriesQuery, productQuery, productsQuery } from "./shared/catalog-queries";
export { discountsQuery } from "./shared/discounts-queries";
export { OrdersBadge } from "./shared/orders-badge";
/** Its part on a workspace's home. */
export { StoreWeek } from "./features/home/store-week";
/** Told on every page of a workspace: the Store manager's drafts as they move. */
export { DraftToasts } from "./features/notices/draft-toasts";
