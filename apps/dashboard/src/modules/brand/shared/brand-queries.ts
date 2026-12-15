/**
 * The brand module's reads with their cache keys, and what is read again after the brand or its files
 * change.
 */
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { brandKey, filesKey } from "@/lib/files/files-queries";
import { type FileKind, getBrand, getProducts, listFiles } from "./brand.service";

export const brandQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: brandKey(workspaceId),
    queryFn: ({ signal }) => getBrand(workspaceId, signal),
  });

export const filesQuery = (workspaceId: string, kind: FileKind | undefined, page: number) =>
  queryOptions({
    queryKey: [...filesKey(workspaceId), { kind: kind ?? null, page }],
    queryFn: ({ signal }) => listFiles(workspaceId, { kind, page }, signal),
    // The page before stays on screen while the next one loads.
    placeholderData: keepPreviousData,
  });

export const productsQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: [...brandKey(workspaceId), "products"],
    queryFn: ({ signal }) => getProducts(workspaceId, signal),
  });

/** After the brand's colours or fonts changed. */
export const brandChanged = (workspaceId: string) =>
  queryClient.invalidateQueries({ queryKey: brandQuery(workspaceId).queryKey, exact: true });

export { filesChanged } from "@/lib/files/files-queries";
