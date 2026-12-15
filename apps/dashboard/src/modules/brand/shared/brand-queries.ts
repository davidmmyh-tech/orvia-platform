/**
 * The brand module's reads with their cache keys, and what is read again after the brand or its files
 * change.
 */
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { type FileKind, getBrand, getProducts, listFiles } from "./brand.service";

export const brandQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "brand"],
    queryFn: ({ signal }) => getBrand(workspaceId, signal),
  });

const filesKey = (workspaceId: string) => ["workspaces", workspaceId, "files"] as const;

export const filesQuery = (workspaceId: string, kind: FileKind | undefined, page: number) =>
  queryOptions({
    queryKey: [...filesKey(workspaceId), { kind: kind ?? null, page }],
    queryFn: ({ signal }) => listFiles(workspaceId, { kind, page }, signal),
    // The page before stays on screen while the next one loads.
    placeholderData: keepPreviousData,
  });

export const productsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: ["workspaces", workspaceId, "brand", "products"],
    queryFn: ({ signal }) => getProducts(workspaceId, signal),
  });

/** After the brand's colours or fonts changed. */
export const brandChanged = (workspaceId: string) =>
  queryClient.invalidateQueries({ queryKey: brandQuery(workspaceId).queryKey, exact: true });

/**
 * After a file was added, changed or removed: the lists, the logos on the brand, and the storage
 * in use, which the top bar reads from `me`.
 */
export const filesChanged = (workspaceId: string) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: filesKey(workspaceId) }),
    queryClient.invalidateQueries({ queryKey: brandQuery(workspaceId).queryKey, exact: true }),
    queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
  ]);
