import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the site module. Hooks and queries call these, never `api` directly. */

type Schemas = components["schemas"];
export type Store = Schemas["StoreDto"];
export type StoreBody = Schemas["SaveStoreDto"];
export type StoreLanguage = Schemas["StoreLanguage"];
export type StoreState = Schemas["StoreState"];
export type PublishRefusal = Schemas["PublishRefusal"];
export type SlugCheck = Schemas["SlugCheckDto"];
export type SlugCheckProblem = Schemas["SlugCheckProblem"];
/** A store's site as the editor reads it: its template's settings, the store's facts and the pictures its pages show. */
export type StoreSite = Schemas["StoreSiteEditorDto"];
/** The templates the store may choose, each with the store's settings in it. */
export type SiteTemplates = Schemas["SiteTemplatesDto"];
export type TemplateKey = Schemas["ChooseTemplateDto"]["template"];
export type SiteChanges = Schemas["SaveStoreSiteDto"];
/** A run of the fill action: the store's texts written from its brief (sites/fill.md). */
export type SiteFill = Schemas["SiteFillDto"];
export type SiteFillError = Schemas["SiteFillError"];
export type StorePictureError = Schemas["StorePictureError"];
export type SiteVideoError = Schemas["SiteVideoError"];
export type SiteFillAsk = Schemas["StartSiteFillDto"];

const at = (workspaceId: string) => ({ params: { path: { workspaceId } } });

export async function getStore(workspaceId: string, signal?: AbortSignal): Promise<Store> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store", { ...at(workspaceId), signal }),
  );
}

export async function saveStore(workspaceId: string, body: StoreBody): Promise<Store> {
  return unwrap(await api.PUT("/v1/workspaces/{workspaceId}/store", { ...at(workspaceId), body }));
}

/** Public at once. Refused with the first thing in the way as the error's key. */
export async function publishStore(workspaceId: string): Promise<Store> {
  return unwrap(await api.POST("/v1/workspaces/{workspaceId}/store/publish", at(workspaceId)));
}

/** Back to a draft: nothing is deleted. */
export async function unpublishStore(workspaceId: string): Promise<Store> {
  return unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/store/publish", at(workspaceId)));
}

/** The store's preview link: the same one until it is reset. */
export async function getPreviewLink(workspaceId: string, signal?: AbortSignal): Promise<string> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/preview", { ...at(workspaceId), signal }),
  ).url;
}

export async function resetPreviewLink(workspaceId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/workspaces/{workspaceId}/store/preview", at(workspaceId)));
}

export async function getSite(workspaceId: string, signal?: AbortSignal): Promise<StoreSite> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/site", { ...at(workspaceId), signal }),
  );
}

/** Changes the settings named and no other. There is no draft: a published store shows them within seconds. */
export async function saveSite(workspaceId: string, body: SiteChanges): Promise<StoreSite> {
  return unwrap(
    await api.PATCH("/v1/workspaces/{workspaceId}/store/site", { ...at(workspaceId), body }),
  );
}

/** The store's last run of the fill action, or null. */
export async function getSiteTemplates(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<SiteTemplates> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/site/templates", {
      params: { path: { workspaceId } },
      signal,
    }),
  );
}

/** Changes the store's template. A public store shows it within seconds. */
export async function chooseSiteTemplate(
  workspaceId: string,
  template: TemplateKey,
): Promise<SiteTemplates> {
  return unwrap(
    await api.PUT("/v1/workspaces/{workspaceId}/store/site/templates/current", {
      params: { path: { workspaceId } },
      body: { template },
    }),
  );
}

export async function getSiteFill(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<SiteFill | null> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/site/fill", { ...at(workspaceId), signal }),
  ).latest;
}

/** The most each part of a run may take, in credits; `group`: one section alone; `photos`: how many were picked for the film. */
export type SiteFillCost = Schemas["SiteFillCostDto"];
export async function getSiteFillCost(workspaceId: string, group: string | null, photos: number, fresh: boolean, signal?: AbortSignal): Promise<SiteFillCost> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/site/fill/cost", {
      params: { path: { workspaceId }, query: { ...(group ? { group } : {}), ...(photos > 0 ? { photos } : {}), ...(fresh ? { fresh } : {}) } },
      signal,
    }),
  );
}

/** Asks for a run. The answer is the run, waiting: its end is read with getSiteFill. */
export async function startSiteFill(workspaceId: string, body: SiteFillAsk): Promise<SiteFill> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/store/site/fill", { ...at(workspaceId), body }),
  );
}

/** One run, the last one or not: what a card of the chat shows. */
export async function getSiteFillById(workspaceId: string, fillId: string, signal?: AbortSignal): Promise<SiteFill> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/site/fill/{fillId}", {
      params: { path: { workspaceId, fillId } },
      signal,
    }),
  );
}

/** Asks for changes on an open proposal: the answer is the run that takes its place, waiting. */
export async function changeSiteProposal(
  workspaceId: string,
  fillId: string,
  body: Schemas["SiteFillAgainDto"],
): Promise<SiteFill> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/store/site/fill/{fillId}/again", {
      params: { path: { workspaceId, fillId } },
      body,
    }),
  );
}

/** Applies an open proposal: the store shows it. The answer is the run, decided. */
export async function approveSiteProposal(workspaceId: string, fillId: string): Promise<SiteFill> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/store/site/fill/{fillId}/approve", {
      params: { path: { workspaceId, fillId } },
    }),
  );
}

/** Discards an open proposal: the store stays as it is. */
export async function discardSiteProposal(workspaceId: string, fillId: string): Promise<SiteFill> {
  return unwrap(
    await api.POST("/v1/workspaces/{workspaceId}/store/site/fill/{fillId}/discard", {
      params: { path: { workspaceId, fillId } },
    }),
  );
}

export async function checkSlug(
  workspaceId: string,
  slug: string,
  signal?: AbortSignal,
): Promise<SlugCheck> {
  return unwrap(
    await api.GET("/v1/workspaces/{workspaceId}/store/slug-check", {
      params: { path: { workspaceId }, query: { slug } },
      signal,
    }),
  );
}
