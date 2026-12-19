/** The catalog module's reads with their cache keys. */
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { getCatalog, getProduct, listCategories, listProducts, listSpecs, type Product, type ProductsFilter } from "./catalog.service";

export const catalogKey = (workspaceId: string) => ["workspaces", workspaceId, "catalog"] as const;

/** The store's currency, low-stock number and language rule. */
export const catalogQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: [...catalogKey(workspaceId), "settings"] as const,
    queryFn: ({ signal }) => getCatalog(workspaceId, signal),
  });

export const productsKey = (workspaceId: string) => [...catalogKey(workspaceId), "products"] as const;

/** The product list under one filter, a page at a time. */
export const productsQuery = (workspaceId: string, filter: ProductsFilter) =>
  infiniteQueryOptions({
    queryKey: [...productsKey(workspaceId), filter] as const,
    queryFn: ({ pageParam, signal }) => listProducts(workspaceId, filter, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

export const productKey = (workspaceId: string, productId: string) => [...catalogKey(workspaceId), "product", productId] as const;

export const productQuery = (workspaceId: string, productId: string) =>
  queryOptions({
    queryKey: productKey(workspaceId, productId),
    queryFn: ({ signal }) => getProduct(workspaceId, productId, signal),
  });

export const categoriesKey = (workspaceId: string) => [...catalogKey(workspaceId), "categories"] as const;

export const categoriesQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: categoriesKey(workspaceId),
    queryFn: ({ signal }) => listCategories(workspaceId, signal),
  });

export const specsKey = (workspaceId: string) => [...catalogKey(workspaceId), "specs"] as const;

export const specsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: specsKey(workspaceId),
    queryFn: ({ signal }) => listSpecs(workspaceId, signal),
  });

/** A product as the API answered it after a change: shown at once, and the lists that count it are read again. */
export function productChanged(workspaceId: string, product: Product): void {
  queryClient.setQueryData(productKey(workspaceId, product.id), product);
  void queryClient.invalidateQueries({ queryKey: productsKey(workspaceId) });
  void queryClient.invalidateQueries({ queryKey: catalogQuery(workspaceId).queryKey });
  void queryClient.invalidateQueries({ queryKey: categoriesKey(workspaceId) });
}
