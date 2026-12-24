import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

type Schemas = components["schemas"];
export type PendingSignup = Schemas["PendingSignupDto"];
export type CustomerAccountSummary = Schemas["CustomerAccountSummaryDto"];
export type CustomerAccountPage = Schemas["CustomerAccountPageDto"];
export type CustomerAccountDetail = Schemas["CustomerAccountDetailDto"];
export type CustomerOverview = Schemas["CustomerOverviewDto"];
export type SuspensionReason = Schemas["SuspendAccountDto"]["reason"];
export type RecoveryRequestSummary = Schemas["RecoveryRequestSummaryDto"];
export type RecoveryRequestPage = Schemas["RecoveryRequestPageDto"];
export type RecoveryRequest = Schemas["RecoveryRequestDto"];
export type RecoveryStatus = RecoveryRequest["status"];
export type RecoveryRejection = Schemas["RejectRecoveryDto"]["reason"];
export type Suppression = Schemas["SuppressionDto"];

/** API calls of the users module. Hooks and queries call these, never `api` directly. */

export async function listPendingSignups(email: string, signal?: AbortSignal): Promise<PendingSignup[]> {
  return unwrap(await api.GET("/v1/admin/pending-signups", { params: { query: { email } }, signal }));
}

export async function verifyPendingSignup(pendingSignupId: string): Promise<void> {
  unwrap(await api.POST("/v1/admin/pending-signups/{pendingSignupId}/verify", { params: { path: { pendingSignupId } } }));
}

export async function getCustomerOverview(signal?: AbortSignal): Promise<CustomerOverview> {
  return unwrap(await api.GET("/v1/admin/customer-accounts/overview", { signal }));
}

export async function listCustomerAccounts(q: string, cursor: string | undefined, signal?: AbortSignal): Promise<CustomerAccountPage> {
  return unwrap(await api.GET("/v1/admin/customer-accounts", { params: { query: { q: q || undefined, cursor } }, signal }));
}

export async function getCustomerAccount(accountId: string, signal?: AbortSignal): Promise<CustomerAccountDetail> {
  return unwrap(await api.GET("/v1/admin/customer-accounts/{accountId}", { params: { path: { accountId } }, signal }));
}

/** Deletes the account at once: no grace period, no way back. */
export async function deleteCustomerAccount(accountId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/admin/customer-accounts/{accountId}", { params: { path: { accountId } } }));
}

export async function suspendAccount(accountId: string, body: { reason: SuspensionReason; message: string | null }): Promise<void> {
  unwrap(await api.PUT("/v1/admin/customer-accounts/{accountId}/suspension", { params: { path: { accountId } }, body }));
}

export async function liftSuspension(accountId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/admin/customer-accounts/{accountId}/suspension", { params: { path: { accountId } } }));
}

export async function listRecoveryRequests(status: RecoveryStatus | undefined, cursor: string | undefined, signal?: AbortSignal): Promise<RecoveryRequestPage> {
  return unwrap(await api.GET("/v1/admin/recovery-requests", { params: { query: { status, cursor } }, signal }));
}

export async function getRecoveryRequest(requestId: string, signal?: AbortSignal): Promise<RecoveryRequest> {
  return unwrap(await api.GET("/v1/admin/recovery-requests/{requestId}", { params: { path: { requestId } }, signal }));
}

export async function linkRecoveryRequest(requestId: string, accountId: string): Promise<void> {
  unwrap(await api.PUT("/v1/admin/recovery-requests/{requestId}/account", { params: { path: { requestId } }, body: { accountId } }));
}

export async function unlinkRecoveryRequest(requestId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/admin/recovery-requests/{requestId}/account", { params: { path: { requestId } } }));
}

export async function approveRecoveryRequest(requestId: string, note: string): Promise<void> {
  unwrap(await api.POST("/v1/admin/recovery-requests/{requestId}/approve", { params: { path: { requestId } }, body: { note } }));
}

export async function rejectRecoveryRequest(requestId: string, body: { reason: RecoveryRejection; note: string | null }): Promise<void> {
  unwrap(await api.POST("/v1/admin/recovery-requests/{requestId}/reject", { params: { path: { requestId } }, body }));
}

export async function getSuppression(email: string, signal?: AbortSignal): Promise<Suppression> {
  return unwrap(await api.GET("/v1/admin/email-suppressions", { params: { query: { email } }, signal }));
}

export async function removeSuppression(email: string): Promise<void> {
  unwrap(await api.DELETE("/v1/admin/email-suppressions", { params: { query: { email } } }));
}
