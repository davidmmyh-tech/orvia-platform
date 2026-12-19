import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the billing module. Hooks and queries call these, never `api` directly. */

export type AdminPayment = components["schemas"]["AdminPaymentDto"];
export type PaymentsPage = components["schemas"]["AdminPaymentsPageDto"];
/** adminPayments_list's query. */
export type PaymentsFilter = { slot?: components["schemas"]["PriceRegion"]; status?: components["schemas"]["PaymentStatus"]; page?: number };
export type BillingOverview = components["schemas"]["BillingOverviewDto"];
export type RefundRequestSummary = components["schemas"]["RefundRequestSummaryDto"];
export type RefundRequestDetail = components["schemas"]["RefundRequestDetailDto"];
export type AccountBilling = components["schemas"]["AccountBillingDto"];
export type PriceRegion = components["schemas"]["PriceRegion"];

export async function listPayments(
  filter: PaymentsFilter,
  signal?: AbortSignal,
): Promise<PaymentsPage> {
  return unwrap(await api.GET("/v1/admin/payments", { params: { query: filter }, signal }));
}

export async function getBillingOverview(signal?: AbortSignal): Promise<BillingOverview> {
  return unwrap(await api.GET("/v1/admin/billing/overview", { signal }));
}

export async function listRefundRequests(signal?: AbortSignal): Promise<RefundRequestSummary[]> {
  return unwrap(await api.GET("/v1/admin/refund-requests", { signal }));
}

export async function getRefundRequest(
  requestId: string,
  signal?: AbortSignal,
): Promise<RefundRequestDetail> {
  return unwrap(
    await api.GET("/v1/admin/refund-requests/{requestId}", {
      params: { path: { requestId } },
      signal,
    }),
  );
}

/** `amount` in the smallest unit, at most what is left to refund. */
export async function approveRefund(
  requestId: string,
  amount: number,
): Promise<RefundRequestDetail> {
  return unwrap(
    await api.POST("/v1/admin/refund-requests/{requestId}/approve", {
      params: { path: { requestId } },
      body: { amount },
    }),
  );
}

export async function refuseRefund(
  requestId: string,
  reason: string,
): Promise<RefundRequestDetail> {
  return unwrap(
    await api.POST("/v1/admin/refund-requests/{requestId}/refuse", {
      params: { path: { requestId } },
      body: { reason },
    }),
  );
}

export async function getAccountBilling(
  accountId: string,
  signal?: AbortSignal,
): Promise<AccountBilling> {
  return unwrap(
    await api.GET("/v1/admin/customer-accounts/{accountId}/billing", {
      params: { path: { accountId } },
      signal,
    }),
  );
}

export type AccountLines = components["schemas"]["LinesDto"];

/** An account's paid slots, next renewal and locked workspaces, as its owner sees them. */
export async function getAccountLines(accountId: string, signal?: AbortSignal): Promise<AccountLines> {
  return unwrap(
    await api.GET("/v1/admin/customer-accounts/{accountId}/lines", {
      params: { path: { accountId } },
      signal,
    }),
  );
}

export async function setBillingCountry(
  accountId: string,
  body: { country: string; reason: string },
): Promise<AccountBilling> {
  return unwrap(
    await api.PUT("/v1/admin/customer-accounts/{accountId}/billing-country", {
      params: { path: { accountId } },
      body,
    }),
  );
}

export type AccountLimits = components["schemas"]["AccountLimitsDto"];
export type AccountGift = components["schemas"]["AccountGiftDto"];
export type GiveGiftBody = components["schemas"]["GiveGiftDto"];
export type LimitFeature = components["schemas"]["LimitFeature"];
export type LimitValue = components["schemas"]["LimitValueDto"];
export type CreditLedger = components["schemas"]["CreditLedgerDto"];
export type CreditEntry = components["schemas"]["CreditEntryDto"];

/** Every change to an account's AI credits, newest first; `before` is the last id of the page before. */
export async function getCreditLedger(accountId: string, before?: string, signal?: AbortSignal): Promise<CreditLedger> {
  return unwrap(await api.GET("/v1/admin/customer-accounts/{accountId}/credit-ledger", { params: { path: { accountId }, query: before ? { before } : {} }, signal }));
}

/** One account's trial, usage against its limits, and staff overrides. */
export async function getAccountLimits(accountId: string, signal?: AbortSignal): Promise<AccountLimits> {
  return unwrap(await api.GET("/v1/admin/customer-accounts/{accountId}/limits", { params: { path: { accountId } }, signal }));
}

/** `endsAt` after the trial's start; before now ends it at once. Audited with the reason. */
export async function setTrialEnd(accountId: string, body: { endsAt: string; reason: string }): Promise<AccountLimits> {
  return unwrap(await api.PUT("/v1/admin/customer-accounts/{accountId}/trial-end", { params: { path: { accountId } }, body }));
}

/** On top of the plan, for good; the owner is emailed. Audited with the reason. */
export async function giveGift(accountId: string, body: GiveGiftBody): Promise<AccountLimits> {
  return unwrap(await api.POST("/v1/admin/customer-accounts/{accountId}/gifts", { params: { path: { accountId } }, body }));
}

/** The gift no longer counts; nothing the account has is removed. Audited with the reason. */
export async function revokeGift(accountId: string, giftId: string, reason: string): Promise<AccountLimits> {
  return unwrap(await api.POST("/v1/admin/customer-accounts/{accountId}/gifts/{giftId}/revoke", { params: { path: { accountId, giftId } }, body: { reason } }));
}

export async function setLimitOverride(accountId: string, feature: LimitFeature, body: { limit: LimitValue; reason: string }): Promise<AccountLimits> {
  return unwrap(await api.PUT("/v1/admin/customer-accounts/{accountId}/overrides/{feature}", { params: { path: { accountId, feature } }, body }));
}

export async function clearLimitOverride(accountId: string, feature: LimitFeature, reason: string): Promise<AccountLimits> {
  return unwrap(await api.DELETE("/v1/admin/customer-accounts/{accountId}/overrides/{feature}", { params: { path: { accountId, feature } }, body: { reason } }));
}
