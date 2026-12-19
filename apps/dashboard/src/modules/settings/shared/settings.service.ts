import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls for the profile. Hooks call these, never `api` directly. */

// Profile saves live in lib/session.service: the user menu changes the language too.
export { type Profile, type UpdateMeBody, updateMe } from "@/lib/session.service";

export async function changePassword(body: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  unwrap(await api.POST("/v1/me/password", { body }));
}

export async function requestEmailChange(body: {
  newEmail: string;
  password: string;
}): Promise<void> {
  unwrap(await api.POST("/v1/me/email", { body }));
}

export async function logoutAll(): Promise<void> {
  unwrap(await api.POST("/v1/auth/logout-all"));
}

/** Starts the caller's own account, with its first workspace (only while they own none). */
export async function startAccount(body: {
  businessName: string;
  country: string;
}): Promise<{ accountId: string; workspaceId: string }> {
  return unwrap(await api.POST("/v1/me/account", { body }));
}

export async function leaveAccount(accountId: string): Promise<void> {
  unwrap(await api.POST("/v1/accounts/{accountId}/leave", { params: { path: { accountId } } }));
}

export type UserDeletion = components["schemas"]["UserDeletionDto"];

export async function getUserDeletion(signal?: AbortSignal): Promise<UserDeletion> {
  return unwrap(await api.GET("/v1/me/deletion", { signal }));
}

/** Confirms the password, then deletes the user (`deleted`) or schedules the accounts they manage (`scheduled`). */
export async function deleteUser(password: string): Promise<"deleted" | "scheduled"> {
  unwrap(await api.POST("/v1/auth/password-confirmation", { body: { password } }));
  return unwrap(await api.DELETE("/v1/me", {})).result;
}
