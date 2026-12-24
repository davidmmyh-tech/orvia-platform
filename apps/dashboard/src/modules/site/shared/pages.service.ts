import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of a store's custom pages (sites/custom-pages.md). */
type Schemas = components["schemas"];
export type StorePages = Schemas["StorePagesDto"];
export type StorePageSummary = Schemas["StorePageSummaryDto"];
export type StorePage = Schemas["StorePageDto"];
export type StorePageState = Schemas["StorePageState"];
export type NewStorePage = Schemas["CreateStorePageDto"];
export type StorePageChanges = Schemas["SaveStorePageDto"];
export type PageSource = Schemas["PageSourceDto"];
export type PageDraft = Schemas["SavePageDraftDto"];
export type SavedPageDraft = Schemas["SavedPageDraftDto"];
export type PageRun = Schemas["PageRunDto"];
export type PageRunError = Schemas["PageRunError"];

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });
const one = (workspaceId: string, pageId: string) => ({
  params: { path: { workspaceId, pageId } },
});

export async function listPages(workspaceId: string, signal?: AbortSignal): Promise<StorePages> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/pages", { ...at(workspaceId), signal }),
  );
}

export async function createPage(workspaceId: string, body: NewStorePage): Promise<StorePage> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/store/pages", { ...at(workspaceId), body }),
  );
}

export async function getPage(
  workspaceId: string,
  pageId: string,
  signal?: AbortSignal,
): Promise<StorePage> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/pages/{pageId}", {
      ...one(workspaceId, pageId),
      signal,
    }),
  );
}

/** The title, description, address, menu and listing: they apply at once. */
export async function savePage(
  workspaceId: string,
  pageId: string,
  body: StorePageChanges,
): Promise<StorePage> {
  return unwrap(
    await api.PATCH("/v1/workspaces/{workspaceId}/store/pages/{pageId}", {
      ...one(workspaceId, pageId),
      body,
    }),
  );
}

/** One language of the draft. The answer says what a page may not have and was left out. */
export async function savePageDraft(
  workspaceId: string,
  pageId: string,
  body: PageDraft,
): Promise<SavedPageDraft> {
  return unwrap(
    await api.PUT("/v1/workspaces/{workspaceId}/store/pages/{pageId}/draft", {
      ...one(workspaceId, pageId),
      body,
    }),
  );
}

/** The draft becomes what visitors see, if it is still the one that was looked at. */
export async function publishPage(
  workspaceId: string,
  pageId: string,
  revision: number,
): Promise<StorePage> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/store/pages/{pageId}/publish", {
      ...one(workspaceId, pageId),
      body: { revision },
    }),
  );
}

export async function unpublishPage(workspaceId: string, pageId: string): Promise<StorePage> {
  return unwrap(
    await api.POST(
      "/v1/workspaces/{workspaceId}/store/pages/{pageId}/unpublish",
      one(workspaceId, pageId),
    ),
  );
}

export async function deletePage(workspaceId: string, pageId: string): Promise<void> {
  unwrap(
    await api.DELETE("/v1/workspaces/{workspaceId}/store/pages/{pageId}", one(workspaceId, pageId)),
  );
}

/** The Web designer's last run on the page, or null when it never had one. */
export async function getPageRun(
  workspaceId: string,
  pageId: string,
  signal?: AbortSignal,
): Promise<PageRun | null> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/pages/{pageId}/run", {
      ...one(workspaceId, pageId),
      signal,
    }),
  ).latest;
}

/** Asks the Web designer to write the page. */
export async function askForPage(
  workspaceId: string,
  pageId: string,
  body: Schemas["StartPageRunDto"],
): Promise<PageRun> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/store/pages/{pageId}/run", {
      ...one(workspaceId, pageId),
      body,
    }),
  );
}

/** Puts back the draft the last run replaced. */
export async function undoPageRun(workspaceId: string, pageId: string): Promise<StorePage> {
  return unwrap(
    await api.POST(
      "/v1/workspaces/{workspaceId}/store/pages/{pageId}/run/undo",
      one(workspaceId, pageId),
    ),
  );
}
