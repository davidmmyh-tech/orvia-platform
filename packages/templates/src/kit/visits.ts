/**
 * The kinds of page a store's visit can start on (docs/features/commerce/sales.md): what the sites
 * app reports and the API counts. Bounded, so the counters are.
 */
export const VISIT_PAGES = ["home", "products", "category", "product", "search", "page", "cart", "checkout", "order"] as const;
export type VisitPage = (typeof VISIT_PAGES)[number];
