/**
 * The reads of a workspace's files with their cache keys, and what is read again after a file is
 * added, changed or removed. Shared by the brand pages and the library picker.
 */
import { infiniteQueryOptions, keepPreviousData, queryOptions } from "@tanstack/react-query";
import { queryClient } from "@/lib/api";
import { meQuery } from "@/lib/session";
import { type FileKind, listFiles } from "./files.service";

export const filesKey = (workspaceId: string) => ["workspaces", workspaceId, "files"] as const;

/** The key of the workspace's brand, which carries its logos. The brand module reads under it. */
export const brandKey = (workspaceId: string) => ["workspaces", workspaceId, "brand"] as const;

/** The library picker's list: only pictures, newest first, a page more each time it is asked. */
export const libraryQuery = (workspaceId: string, filter: { kind?: FileKind; q: string }) =>
  infiniteQueryOptions({
    queryKey: [...filesKey(workspaceId), "library", { kind: filter.kind ?? null, q: filter.q }],
    queryFn: ({ pageParam, signal }) =>
      listFiles(
        workspaceId,
        { kind: filter.kind, pictures: "1", q: filter.q || undefined, page: pageParam },
        signal,
      ),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    // The list before stays on screen while a search or a filter loads.
    placeholderData: keepPreviousData,
  });

/** On a query's `meta`: what an editor is editing. Read once, and read again only when the editor itself asks: a refetch starts the editor again. */
export const BEING_EDITED = { beingEdited: true } as const;

/**
 * After a file was added, changed or removed: everything read for the workspace, since a file can
 * show anywhere in it (the lists, the logos on the brand, a chat message's pictures), and the
 * storage in use, which the top bar reads from `me`.
 */
export const filesChanged = (workspaceId: string) =>
  Promise.all([
    // Not what an editor is editing (`BEING_EDITED`): a picture uploaded from an editor's own window must not start that editor again under the window.
    queryClient.invalidateQueries({ queryKey: ["workspaces", workspaceId], predicate: (query) => query.meta?.beingEdited !== true }),
    queryClient.invalidateQueries({ queryKey: meQuery.queryKey }),
  ]);

/**
 * The videos the team made for the workspace, newest first (docs/features/videos.md): what a
 * store's page can show. The API checks a chosen one again when it is saved.
 */
export const videosQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: [...filesKey(workspaceId), "videos"],
    queryFn: ({ signal }) => listFiles(workspaceId, { kind: "generated_video" }, signal),
  });
