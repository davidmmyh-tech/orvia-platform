declare const resolved: unique symbol;

/**
 * The one store a storefront request acts for (plan 10 shared rules, "One store never reads
 * another's"). Only `Stores.scope` makes one, from the store id the sites app resolved from the
 * host, never from a path, a query or a body. Everything a store's visitor reads or changes takes
 * a scope and filters with `inStore`, so a query cannot be written for a store the request is not for.
 */
export interface StoreScope {
  readonly storeId: string;
  readonly [resolved]: true;
}

/** Called by `Stores.scope` only, once the store is known to exist. */
export const scopeOf = (storeId: string): StoreScope => ({ storeId }) as StoreScope;

/** The filter every query on a store's own rows carries. */
export const inStore = (scope: StoreScope): { storeId: string } => ({ storeId: scope.storeId });
