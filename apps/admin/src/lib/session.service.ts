import type { components } from "@orvistra/api-client";
import { ApiError, api, unwrap } from "./api";

export type StaffProfile = components["schemas"]["StaffProfileDto"];

/** API calls for the signed-in session. Hooks and queries call these, never `api` directly. */

/** The signed-in staff member, or null when signed out. Throws when the API cannot answer. */
export async function getCurrentStaff(signal?: AbortSignal): Promise<StaffProfile | null> {
  try {
    return unwrap(await api.GET("/v1/admin/auth/staff/me", { signal }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/** Ends the session on the API. */
export async function logout(): Promise<void> {
  await api.POST("/v1/admin/auth/staff/logout");
}
