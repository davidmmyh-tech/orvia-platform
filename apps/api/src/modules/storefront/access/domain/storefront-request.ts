import type { StoreScope } from "@/modules/core/sites/sites.module";

/** What the guard leaves on a storefront request. `scope` is null only on a @WithoutStore() route. */
export interface StorefrontRequest {
  scope: StoreScope | null;
  /** The shopper's address as the sites app forwarded it; null when a page is being rendered for no one. */
  shopperIp: string | null;
  /** The signed-in shopper of this store, set after the guard from the account cookie the sites app forwarded; null for a guest (docs/features/commerce/shopper-accounts.md). */
  shopper?: { id: string; email: string } | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      storefront?: StorefrontRequest;
    }
  }
}
