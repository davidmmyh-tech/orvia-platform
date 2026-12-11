import type { components } from "@orvia/api-client";
import { ApiError, api, unwrap } from "./api";

export type Me = components["schemas"]["MeDto"];

/** API calls for the signed-in session. Hooks and queries call these, never `api` directly. */

/** The signed-in user with their accounts and workspaces, or null when signed out. Throws when the API cannot answer. */
export async function getMe(signal?: AbortSignal): Promise<Me | null> {
  try {
    return unwrap(await api.GET("/v1/auth/me", { signal }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/** Ends this session on the API. */
export async function logout(): Promise<void> {
  unwrap(await api.POST("/v1/auth/logout"));
}
