import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

export type Flag = components["schemas"]["FlagDto"];
export type FlagKey = components["schemas"]["FlagKey"];

/** API calls of the flags module. Hooks and queries call these, never `api` directly. */

export async function listFlags(signal?: AbortSignal): Promise<Flag[]> {
  return unwrap(await api.GET("/v1/admin/flags", { signal }));
}

export async function setFlag(flagKey: FlagKey, enabled: boolean): Promise<Flag> {
  return unwrap(await api.PUT("/v1/admin/flags/{flagKey}", { params: { path: { flagKey } }, body: { enabled } }));
}
