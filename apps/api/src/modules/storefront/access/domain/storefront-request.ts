import type { StoreScope } from "@/modules/core/sites/sites.module";

/** What the guard leaves on a storefront request. `scope` is null only on a @WithoutStore() route. */
export interface StorefrontRequest {
  scope: StoreScope | null;
  /** The shopper's address as the sites app forwarded it; null when a page is being rendered for no one. */
  shopperIp: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      storefront?: StorefrontRequest;
    }
  }
}
