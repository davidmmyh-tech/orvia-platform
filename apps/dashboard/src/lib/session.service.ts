import type { components } from "@orvistra/api-client";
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

export type Profile = components["schemas"]["MeUserDto"];
export type UpdateMeBody = components["schemas"]["UpdateMeDto"];

/** Name and language of the signed-in user: the profile page and the user menu's language. */
export async function updateMe(body: UpdateMeBody): Promise<Profile> {
  return unwrap(await api.PATCH("/v1/me", { body }));
}

/** Ends this session on the API. */
export async function logout(): Promise<void> {
  unwrap(await api.POST("/v1/auth/logout"));
}

/** "This wasn't me": cancels a recovery request linked to the account the user owns. */
export async function cancelRecovery(): Promise<void> {
  unwrap(await api.DELETE("/v1/me/account-recovery"));
}

/** "Ask the owner" to choose a plan, while the account has none. */
export async function askOwnerForPlan(accountId: string): Promise<void> {
  unwrap(
    await api.POST("/v1/accounts/{accountId}/plan-request", { params: { path: { accountId } } }),
  );
}
