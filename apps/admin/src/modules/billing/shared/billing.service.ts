import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the billing module. Hooks and queries call these, never `api` directly. */

export type AdminPayment = components["schemas"]["AdminPaymentDto"];
export type PaymentsPage = components["schemas"]["AdminPaymentsPageDto"];
/** adminPayments_list's query. */
export type PaymentsFilter = { status?: components["schemas"]["PaymentStatus"]; page?: number };
export type BillingOverview = components["schemas"]["BillingOverviewDto"];
export type RefundRequestSummary = components["schemas"]["RefundRequestSummaryDto"];
export type RefundRequestDetail = components["schemas"]["RefundRequestDetailDto"];
export type AccountBilling = components["schemas"]["AccountBillingDto"];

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

export type PublicPackage = components["schemas"]["PublicPackageDto"];
export type PlanChoice = components["schemas"]["SubscriptionChoiceDto"];
export type PlanQuote = components["schemas"]["SubscriptionQuoteDto"];
export type GivePlanBody = components["schemas"]["GivePlanDto"];

export async function listPackagesOnSale(signal?: AbortSignal): Promise<components["schemas"]["PublicPackagesDto"]> {
  return unwrap(await api.GET("/v1/packages", { signal }));
}

/** What a plan would cost the owner, and who keeps their place. Nothing is given. */
export async function quoteGivenPlan(accountId: string, body: PlanChoice, signal?: AbortSignal): Promise<PlanQuote> {
  return unwrap(await api.POST("/v1/admin/customer-accounts/{accountId}/given-plan/quote", { params: { path: { accountId } }, body, signal }));
}

/** Free, and running at once; the owner is emailed. `startKey` names this attempt: sent again, it gives nothing more. */
export async function givePlan(accountId: string, body: GivePlanBody): Promise<AccountBilling> {
  return unwrap(await api.POST("/v1/admin/customer-accounts/{accountId}/given-plan", { params: { path: { accountId } }, body }));
}

export async function endGivenPlan(accountId: string, reason: string): Promise<AccountBilling> {
  return unwrap(await api.POST("/v1/admin/customer-accounts/{accountId}/given-plan/end", { params: { path: { accountId } }, body: { reason } }));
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

export type AccountLimits = components["schemas"]["AccountLimitsDto"];
export type AccountGift = components["schemas"]["AccountGiftDto"];
export type GiveGiftBody = components["schemas"]["GiveGiftDto"];
export type LimitFeature = components["schemas"]["LimitFeature"];
/** What a plan limits and staff override; free custom designs are only ever a gift. */
export type PlanFeature = Exclude<LimitFeature, "customDesigns">;
export type LimitValue = components["schemas"]["LimitValueDto"];
export type CreditLedger = components["schemas"]["CreditLedgerDto"];
export type CreditEntry = components["schemas"]["CreditEntryDto"];

/** Every change to an account's AI credits, newest first; `before` is the last id of the page before. */
export async function getCreditLedger(accountId: string, before?: string, signal?: AbortSignal): Promise<CreditLedger> {
  return unwrap(await api.GET("/v1/admin/customer-accounts/{accountId}/credit-ledger", { params: { path: { accountId }, query: before ? { before } : {} }, signal }));
}

/** One account's plan source, usage against its limits, and staff overrides. */
export async function getAccountLimits(accountId: string, signal?: AbortSignal): Promise<AccountLimits> {
  return unwrap(await api.GET("/v1/admin/customer-accounts/{accountId}/limits", { params: { path: { accountId } }, signal }));
}

/** On top of the plan, for good; the owner is emailed. Audited with the reason. */
export async function giveGift(accountId: string, body: GiveGiftBody): Promise<AccountLimits> {
  return unwrap(await api.POST("/v1/admin/customer-accounts/{accountId}/gifts", { params: { path: { accountId } }, body }));
}

/** The gift no longer counts; nothing the account has is removed. Audited with the reason. */
export async function revokeGift(accountId: string, giftId: string, reason: string): Promise<AccountLimits> {
  return unwrap(await api.POST("/v1/admin/customer-accounts/{accountId}/gifts/{giftId}/revoke", { params: { path: { accountId, giftId } }, body: { reason } }));
}

export async function setLimitOverride(accountId: string, feature: PlanFeature, body: { limit: LimitValue; reason: string }): Promise<AccountLimits> {
  return unwrap(await api.PUT("/v1/admin/customer-accounts/{accountId}/overrides/{feature}", { params: { path: { accountId, feature } }, body }));
}

export async function clearLimitOverride(accountId: string, feature: PlanFeature, reason: string): Promise<AccountLimits> {
  return unwrap(await api.DELETE("/v1/admin/customer-accounts/{accountId}/overrides/{feature}", { params: { path: { accountId, feature } }, body: { reason } }));
}
