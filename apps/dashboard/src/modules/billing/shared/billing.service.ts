import type { components } from "@orvia/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the billing module. Hooks and queries call these, never `api` directly. */

export type SubscriptionState = components["schemas"]["SubscriptionStateDto"];
export type Subscription = components["schemas"]["SubscriptionDto"];
export type Payment = components["schemas"]["PaymentDto"];
export type Receipt = components["schemas"]["ReceiptDto"];
export type PublicPackage = components["schemas"]["PublicPackageDto"];
export type PublicPackages = components["schemas"]["PublicPackagesDto"];
export type BillingPeriod = components["schemas"]["BillingPeriod"];
export type Usage = components["schemas"]["UsageDto"];
export type Credits = components["schemas"]["CreditsDto"];
export type AddOns = components["schemas"]["AddOnsDto"];
export type AddOnOffer = components["schemas"]["AddOnOfferDto"];
export type AddOnPurchase = components["schemas"]["AddOnPurchaseDto"];
export type LimitFeature = components["schemas"]["LimitFeature"];
export type AddOnFeature = components["schemas"]["AddOnFeature"];
/** What an add-on adds: a bought one, or a payment for one. */
export type AddOnAmount = { feature: AddOnFeature; quantity: number; credits: number | null };

const account = (accountId: string) => ({ params: { path: { accountId } } });

export async function getSubscription(
  accountId: string,
  signal?: AbortSignal,
): Promise<SubscriptionState> {
  return unwrap(
    await api.GET("/v1/accounts/{accountId}/subscription", { ...account(accountId), signal }),
  );
}

/** What the account uses against its plan's limits, and where the limits come from. */
export async function getUsage(accountId: string, signal?: AbortSignal): Promise<Usage> {
  return unwrap(await api.GET("/v1/accounts/{accountId}/usage", { ...account(accountId), signal }));
}

/** `purchaseKey` names this attempt: sending it again never charges twice. */
export async function buyAddOn(
  accountId: string,
  body: { feature: AddOnFeature; quantity: number; purchaseKey: string },
): Promise<AddOnPurchase> {
  return unwrap(
    await api.POST("/v1/accounts/{accountId}/add-ons", { ...account(accountId), body }),
  );
}

/** The packages on sale and each region's VAT note: the same list the landing shows. */
export async function listPackages(signal?: AbortSignal): Promise<PublicPackages> {
  return unwrap(await api.GET("/v1/packages", { signal }));
}

/** `startKey` names this attempt: sending it again (a retry, a double click) never charges twice. */
export async function startSubscription(
  accountId: string,
  body: { packageId: string; period: BillingPeriod; startKey: string },
): Promise<Subscription> {
  return unwrap(
    await api.POST("/v1/accounts/{accountId}/subscription", { ...account(accountId), body }),
  );
}

export async function scheduleChange(
  accountId: string,
  body: { packageId: string; period: BillingPeriod },
): Promise<Subscription> {
  return unwrap(
    await api.PUT("/v1/accounts/{accountId}/subscription/scheduled-change", {
      ...account(accountId),
      body,
    }),
  );
}

export async function clearScheduledChange(accountId: string): Promise<Subscription> {
  return unwrap(
    await api.DELETE("/v1/accounts/{accountId}/subscription/scheduled-change", account(accountId)),
  );
}

export async function cancelSubscription(accountId: string): Promise<Subscription> {
  return unwrap(await api.POST("/v1/accounts/{accountId}/subscription/cancel", account(accountId)));
}

export async function resumeSubscription(accountId: string): Promise<Subscription> {
  return unwrap(await api.POST("/v1/accounts/{accountId}/subscription/resume", account(accountId)));
}

export async function listPayments(accountId: string, signal?: AbortSignal): Promise<Payment[]> {
  return unwrap(
    await api.GET("/v1/accounts/{accountId}/payments", { ...account(accountId), signal }),
  );
}

export async function getReceipt(
  accountId: string,
  paymentId: string,
  signal?: AbortSignal,
): Promise<Receipt> {
  return unwrap(
    await api.GET("/v1/accounts/{accountId}/payments/{paymentId}", {
      params: { path: { accountId, paymentId } },
      signal,
    }),
  );
}

export async function requestRefund(
  accountId: string,
  paymentId: string,
  reason: string,
): Promise<void> {
  unwrap(
    await api.POST("/v1/accounts/{accountId}/payments/{paymentId}/refund-request", {
      params: { path: { accountId, paymentId } },
      body: { reason },
    }),
  );
}
