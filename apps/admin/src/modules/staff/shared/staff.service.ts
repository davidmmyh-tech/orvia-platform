import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

export type StaffAccount = components["schemas"]["StaffAccountDto"];
export type CreateStaffRequest = components["schemas"]["CreateStaffDto"];
export type ResetStaffPasswordRequest = components["schemas"]["ResetStaffPasswordDto"];
export type UpdateStaffRequest = components["schemas"]["UpdateStaffDto"];

/** API calls of the staff module. Hooks and queries call these, never `api` directly. */

export async function listStaff(signal?: AbortSignal): Promise<StaffAccount[]> {
  return unwrap(await api.GET("/v1/admin/staff", { signal }));
}

/** The new account, and its generated password (shown once) when none was chosen. */
export async function createStaff(body: CreateStaffRequest) {
  return unwrap(await api.POST("/v1/admin/staff", { body }));
}

export async function resetStaffPassword(staffId: string, body: ResetStaffPasswordRequest) {
  return unwrap(await api.POST("/v1/admin/staff/{staffId}/password", { params: { path: { staffId } }, body }));
}

export async function updateStaff(staffId: string, body: UpdateStaffRequest): Promise<StaffAccount> {
  return unwrap(await api.PATCH("/v1/admin/staff/{staffId}", { params: { path: { staffId } }, body }));
}
