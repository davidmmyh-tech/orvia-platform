import type { components } from "@orvia/api-client";
import { api, unwrap } from "@/lib/api";

export type PendingSignup = components["schemas"]["PendingSignupDto"];

/** API calls of the users module. Hooks and queries call these, never `api` directly. */

export async function listPendingSignups(email: string, signal?: AbortSignal): Promise<PendingSignup[]> {
  return unwrap(await api.GET("/v1/admin/pending-signups", { params: { query: { email } }, signal }));
}

export async function verifyPendingSignup(pendingSignupId: string): Promise<void> {
  unwrap(await api.POST("/v1/admin/pending-signups/{pendingSignupId}/verify", { params: { path: { pendingSignupId } } }));
}
