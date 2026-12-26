/** The catalog module's reads with their cache keys. */
import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { getCatalog, getDraft, getPayments, getProduct, getShipping, listCategories, listDrafts, listProducts, listSpecs, type Product, type ProductDraft, type ProductsFilter } from "./catalog.service";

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

export const draftsKey = (workspaceId: string) => [...catalogKey(workspaceId), "drafts"] as const;

/** How often the drafts are read again while the Store manager works on one. */
const DRAFT_POLL_MS = 3000;
export const isDraftRunning = (draft: Pick<ProductDraft, "status">): boolean => draft.status === "queued" || draft.status === "working";

/** One draft, decided or not: what a card of the chat shows once the list no longer holds it. */
export const draftQuery = (workspaceId: string, draftId: string) =>
  queryOptions({
    queryKey: [...draftsKey(workspaceId), draftId] as const,
    queryFn: ({ signal }) => getDraft(workspaceId, draftId, signal),
    staleTime: 0,
  });

/** The Store manager's drafts not decided yet: read again while one is being made. */
export const draftsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: draftsKey(workspaceId),
    queryFn: ({ signal }) => listDrafts(workspaceId, signal),
    refetchInterval: (query) => (query.state.data?.some(isDraftRunning) ? DRAFT_POLL_MS : false),
  });

export const paymentsKey = (workspaceId: string) => [...catalogKey(workspaceId), "payments"] as const;

/** The store's gateway and the ones it can connect. */
export const paymentsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: paymentsKey(workspaceId),
    queryFn: ({ signal }) => getPayments(workspaceId, signal),
  });

export const shippingKey = (workspaceId: string) => [...catalogKey(workspaceId), "shipping"] as const;

/** How the store's orders reach shoppers, and its number for orders through chat. */
export const shippingQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: shippingKey(workspaceId),
    queryFn: ({ signal }) => getShipping(workspaceId, signal),
  });
