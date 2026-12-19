import type { components } from "@orvistra/api-client";
import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

export type StorageNumbers = components["schemas"]["StorageNumbersDto"];
export type StorageCheck = components["schemas"]["StorageCheckDto"];
export type WorkspaceStoragePage = components["schemas"]["WorkspaceStoragePageDto"];

/** API calls of the storage module (files-and-storage.md, Admin). Hooks and queries call these, never `api` directly. */

export async function getStorage(signal?: AbortSignal): Promise<StorageNumbers> {
  return unwrap(await api.GET("/v1/admin/storage", { signal }));
}

export async function listStorageWorkspaces(page: number, signal?: AbortSignal): Promise<WorkspaceStoragePage> {
  return unwrap(await api.GET("/v1/admin/storage/workspaces", { params: { query: { page } }, signal }));
}

/** Queues the check of storage against the database. `force`: remove blobs with no row whatever their number. */
export async function runStorageCheck(force: boolean): Promise<void> {
  unwrap(await api.POST("/v1/admin/storage/checks", { body: { force } }));
}

/** Puts blob removals that gave up back in line. Answers how many. */
export async function retryStuckDeletions(): Promise<number> {
  return unwrap(await api.POST("/v1/admin/storage/deletions/retry")).count;
}

export const storageQuery = queryOptions({
  queryKey: ["storage", "numbers"],
  queryFn: ({ signal }) => getStorage(signal),
});

export const storageWorkspacesQuery = (page: number) =>
  queryOptions({
    queryKey: ["storage", "workspaces", page],
    queryFn: ({ signal }) => listStorageWorkspaces(page, signal),
    placeholderData: keepPreviousData,
  });

export type StorageSettings = components["schemas"]["StorageSettingsDto"];
export type SetStorageSettingsBody = components["schemas"]["SetStorageSettingsDto"];

export async function getStorageSettings(signal?: AbortSignal): Promise<StorageSettings> {
  return unwrap(await api.GET("/v1/admin/storage/settings", { signal }));
}

/** Saves both settings. `revision` is the one read: another save in between answers `conflict`. */
export async function saveStorageSettings(body: SetStorageSettingsBody): Promise<StorageSettings> {
  return unwrap(await api.PUT("/v1/admin/storage/settings", { body }));
}

export const storageSettingsQuery = queryOptions({
  queryKey: ["storage", "settings"],
  queryFn: ({ signal }) => getStorageSettings(signal),
});
