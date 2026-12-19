import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

export type SetupStatus = components["schemas"]["SetupStatusDto"];
export type SignInRequest = components["schemas"]["StaffLoginDto"];
export type SetupRequest = components["schemas"]["FirstSetupDto"];

/** API calls of the auth module. Hooks and queries call these, never `api` directly. */

export async function getSetupStatus(signal?: AbortSignal): Promise<SetupStatus> {
  return unwrap(await api.GET("/v1/admin/auth/setup", { signal }));
}

/** Creates the first admin and signs them in. */
export async function completeSetup(body: SetupRequest) {
  return unwrap(await api.POST("/v1/admin/auth/setup", { body }));
}

/** Signs in; the API sets the session cookie. */
export async function signIn(body: SignInRequest): Promise<void> {
  unwrap(await api.POST("/v1/admin/auth/staff/login", { body }));
}
