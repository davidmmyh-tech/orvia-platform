/** API calls of the CMS module (landing-cms.md). Hooks and queries call these, never `api` directly. */
import type { components } from "@orvistra/api-client";
import type { ContentKey } from "@orvistra/content/schemas";
import { api, unwrap } from "@/lib/api";

export type ContentEntrySummary = components["schemas"]["ContentEntrySummaryDto"];
export type ContentEntry = components["schemas"]["ContentEntryDto"];
export type ContentVersion = components["schemas"]["ContentVersionDto"];
export type LandingRefresh = components["schemas"]["LandingRefreshDto"];
export type PublishResult = components["schemas"]["PublishResultDto"];

/** API calls of the cms module (docs/features/landing-cms.md). Hooks and queries call these, never `api` directly. */

const entryPath = (key: ContentKey) => ({ params: { path: { key } } });

export async function listEntries(signal?: AbortSignal): Promise<ContentEntrySummary[]> {
  return unwrap(await api.GET("/v1/admin/content/entries", { signal }));
}

export async function getEntry(key: ContentKey, signal?: AbortSignal): Promise<ContentEntry> {
  return unwrap(await api.GET("/v1/admin/content/entries/{key}", { ...entryPath(key), signal }));
}

/** `baseVersion`: the draftVersion the editor loaded; refused with content_draft_conflict if someone saved since. */
export async function saveDraft(key: ContentKey, baseVersion: number, content: Record<string, unknown>): Promise<ContentEntry> {
  return unwrap(await api.PUT("/v1/admin/content/entries/{key}/draft", { ...entryPath(key), body: { baseVersion, content } }));
}

export async function publishEntry(key: ContentKey, draftVersion: number): Promise<PublishResult> {
  return unwrap(await api.POST("/v1/admin/content/entries/{key}/publish", { ...entryPath(key), body: { draftVersion } }));
}

export async function listVersions(key: ContentKey, signal?: AbortSignal): Promise<ContentVersion[]> {
  return unwrap(await api.GET("/v1/admin/content/entries/{key}/versions", { ...entryPath(key), signal }));
}

export async function rollbackEntry(key: ContentKey, version: number): Promise<PublishResult> {
  return unwrap(await api.POST("/v1/admin/content/entries/{key}/versions/{version}/rollback", { params: { path: { key, version } } }));
}

export async function listRefreshes(signal?: AbortSignal): Promise<LandingRefresh[]> {
  return unwrap(await api.GET("/v1/admin/content/refreshes", { signal }));
}

export async function retryRefresh(refreshId: string): Promise<LandingRefresh> {
  return unwrap(await api.POST("/v1/admin/content/refreshes/{refreshId}/retry", { params: { path: { refreshId } } }));
}
