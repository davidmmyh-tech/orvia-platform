/** A store's custom pages: the reads with their cache keys (sites/custom-pages.md). */
import { queryOptions } from "@tanstack/react-query";
import { BEING_EDITED } from "@/lib/files/files-queries";
import { getPage, getPageRun, listPages, type PageRun } from "./pages.service";
import { storeKey } from "./site-queries";

export const pagesKey = (workspaceId: string) => [...storeKey(workspaceId), "pages"] as const;

export const pagesQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: [...pagesKey(workspaceId), "list"] as const,
    queryFn: ({ signal }) => listPages(workspaceId, signal),
  });

/** A page with its draft, for the editor: read when it opens and not again behind it, as what is being edited is newer. */
export const pageQuery = (workspaceId: string, pageId: string) =>
  queryOptions({
    queryKey: [...pagesKey(workspaceId), "page", pageId] as const,
    queryFn: ({ signal }) => getPage(workspaceId, pageId, signal),
    // A file added from the editor (a picture uploaded in its own window) reads nothing of this again.
    meta: BEING_EDITED,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

const RUN_POLL_MS = 2_000;
export const isPageRunGoing = (run: PageRun | null | undefined): boolean =>
  run?.status === "queued" || run?.status === "working";
/** The Web designer's last run on a page, asked again while it goes. */
export const pageRunQuery = (workspaceId: string, pageId: string) =>
  queryOptions({
    queryKey: [...pagesKey(workspaceId), "page", pageId, "run"] as const,
    queryFn: ({ signal }) => getPageRun(workspaceId, pageId, signal),
    refetchInterval: (query) => (isPageRunGoing(query.state.data) ? RUN_POLL_MS : false),
  });
