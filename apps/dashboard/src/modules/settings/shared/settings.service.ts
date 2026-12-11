import type { components } from "@orvia/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls for the profile. Hooks call these, never `api` directly. */

export type Profile = components["schemas"]["MeUserDto"];
export type UpdateMeBody = components["schemas"]["UpdateMeDto"];

export async function updateMe(body: UpdateMeBody): Promise<Profile> {
  return unwrap(await api.PATCH("/v1/me", { body }));
}

export async function changePassword(body: { currentPassword: string; newPassword: string }): Promise<void> {
  unwrap(await api.POST("/v1/me/password", { body }));
}

export async function requestEmailChange(body: { newEmail: string; password: string }): Promise<void> {
  unwrap(await api.POST("/v1/me/email", { body }));
}

export async function logoutAll(): Promise<void> {
  unwrap(await api.POST("/v1/auth/logout-all"));
}
