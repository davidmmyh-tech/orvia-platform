/** The site module's reads with their cache keys. */
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { BEING_EDITED } from "@/lib/files/files-queries";
import {
  checkSlug,
  getPreviewLink,
  getSite,
  getSiteFill,
  getSiteFillById,
  getSiteFillCost,
  getSiteTemplates,
  getStore,
  type SiteFill,
} from "./site.service";

export const storeKey = (workspaceId: string) => ["workspaces", workspaceId, "store"] as const;

export const storeQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: storeKey(workspaceId),
    queryFn: ({ signal }) => getStore(workspaceId, signal),
  });

export const previewLinkKey = (workspaceId: string) =>
  [...storeKey(workspaceId), "preview"] as const;

/** The store's preview link. It changes only when it is reset. */
export const previewLinkQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: previewLinkKey(workspaceId),
    queryFn: ({ signal }) => getPreviewLink(workspaceId, signal),
    staleTime: Infinity,
  });

export const siteKey = (workspaceId: string) => [...storeKey(workspaceId), "site"] as const;

/**
 * The store's site, for the editor. Read once when the editor opens and not again behind it: what
 * the person is typing is newer than anything a refetch would bring.
 */
export const siteQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: siteKey(workspaceId),
    queryFn: ({ signal }) => getSite(workspaceId, signal),
    // A file added from the editor (a picture uploaded in its own window) reads nothing of this again.
    meta: BEING_EDITED,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

export const siteTemplatesKey = (workspaceId: string) =>
  [...storeKey(workspaceId), "templates"] as const;

/** The templates the store may choose (sites/templates.md), each with the store as it would be in it. */
export const siteTemplatesQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: siteTemplatesKey(workspaceId),
    queryFn: ({ signal }) => getSiteTemplates(workspaceId, signal),
  });

export const siteFillKey = (workspaceId: string) => [...siteKey(workspaceId), "fill"] as const;
/** A run that has not ended: the site is not edited while it goes. */
export const isFillRunning = (fill: SiteFill | null | undefined): boolean =>
  fill?.status === "queued" || fill?.status === "working";
/** How often a run that is going is asked about. */
const FILL_POLL_MS = 1500;
/** How often a film that is being made for the site is asked about: it takes minutes. */
const FILM_POLL_MS = 10_000;

/** The store's last run of the fill action (sites/fill.md), asked again while it is going. */
export const siteFillQuery = (workspaceId: string) =>
  queryOptions({
    queryKey: siteFillKey(workspaceId),
    queryFn: ({ signal }) => getSiteFill(workspaceId, signal),
    refetchInterval: (query) => (isFillRunning(query.state.data) ? FILL_POLL_MS : query.state.data?.videos.length ? FILM_POLL_MS : false),
  });

/** What a run may take, asked each time the dialog opens: prices and what the site has change. */
export const siteFillCostQuery = (workspaceId: string, group: string | null, photos: number, fresh = false) =>
  queryOptions({
    queryKey: [...siteFillKey(workspaceId), "cost", group, photos, fresh] as const,
    queryFn: ({ signal }) => getSiteFillCost(workspaceId, group, photos, fresh, signal),
    // Photos added or removed: what was said stays until the new number is there.
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
  });

/** One run by its id, the last one or not, asked again while it is going. */
export const siteFillByIdQuery = (workspaceId: string, fillId: string) =>
  queryOptions({
    queryKey: [...siteFillKey(workspaceId), fillId] as const,
    queryFn: ({ signal }) => getSiteFillById(workspaceId, fillId, signal),
    staleTime: 0,
    refetchInterval: (query) => (isFillRunning(query.state.data) ? FILL_POLL_MS : false),
  });

/** Whether the store could take an address, asked while it is typed. Saving checks again. */
export const slugCheckQuery = (workspaceId: string, slug: string) =>
  queryOptions({
    queryKey: [...storeKey(workspaceId), "slug-check", slug],
    queryFn: ({ signal }) => checkSlug(workspaceId, slug, signal),
    staleTime: 30_000,
    retry: false,
  });
