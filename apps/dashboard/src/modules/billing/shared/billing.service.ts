import type { components } from "@orvistra/api-client";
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
/** What a bought add-on or its payment names: what is sold now, and a workspace bought once before lines (history). */
export type BoughtAddOnFeature = components["schemas"]["BoughtAddOnFeature"];
export type AddOnAmount = { feature: BoughtAddOnFeature; quantity: number; credits: number | null };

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

export type { Lines, SlotFeature } from "@/lib/lines-query";
export type LineOffer = components["schemas"]["LineOfferDto"];
export type LineSlot = components["schemas"]["LineSlotDto"];
export type LinePurchase = components["schemas"]["LinePurchaseDto"];
export type Renewal = components["schemas"]["RenewalDto"];
export type RenewalListBody = components["schemas"]["SetRenewalListDto"];
export type SubscriptionQuote = components["schemas"]["SubscriptionQuoteDto"];
export type SubscriptionChoice = components["schemas"]["SubscriptionChoiceDto"];
export type ChangeQuote = components["schemas"]["ChangeQuoteDto"];
export type ChangeChoice = components["schemas"]["ChangeChoiceDto"];
export type BetterDeal = components["schemas"]["BetterDealDto"];
export type ChosenPlan = components["schemas"]["ChosenPlanDto"];
type LinesAnswer = components["schemas"]["LinesDto"];

/** Buys places for the days left of the paid period, in one payment. `purchaseKey` names this attempt: sending it again never charges twice. */
export async function buyLines(
  accountId: string,
  body: { workspaces: number; websites: number; purchaseKey: string },
): Promise<LinePurchase> {
  return unwrap(await api.POST("/v1/accounts/{accountId}/lines", { ...account(accountId), body }));
}

/** What renews: which workspaces stay, which keep their website, how many free slots. Answers the lines as they now stand. */
export async function setRenewalList(
  accountId: string,
  body: RenewalListBody,
): Promise<LinesAnswer> {
  return unwrap(
    await api.PUT("/v1/accounts/{accountId}/renewal-list", { ...account(accountId), body }),
  );
}

/** Blocks of extra monthly credits from the next period: the whole number. Answers the lines as they now stand. */
export async function setNextCredits(accountId: string, blocks: number): Promise<LinesAnswer> {
  return unwrap(
    await api.PUT("/v1/accounts/{accountId}/next-credits", {
      ...account(accountId),
      body: { blocks },
    }),
  );
}

export async function setWebsite(
  accountId: string,
  workspaceId: string,
  on: boolean,
): Promise<LinesAnswer> {
  return unwrap(
    await api.PUT("/v1/accounts/{accountId}/workspaces/{workspaceId}/website", {
      params: { path: { accountId, workspaceId } },
      body: { on },
    }),
  );
}

export async function unlockWorkspace(
  accountId: string,
  workspaceId: string,
): Promise<LinesAnswer> {
  return unwrap(
    await api.POST("/v1/accounts/{accountId}/workspaces/{workspaceId}/unlock", {
      params: { path: { accountId, workspaceId } },
    }),
  );
}

/** What a first purchase would charge and who keeps their place. Charges and changes nothing. */
export async function quoteSubscription(
  accountId: string,
  body: SubscriptionChoice,
  signal?: AbortSignal,
): Promise<SubscriptionQuote> {
  return unwrap(
    await api.POST("/v1/accounts/{accountId}/subscription/quote", {
      ...account(accountId),
      body,
      signal,
    }),
  );
}

/** What changes to a live plan come to: due today apart from the next payment. Charges and changes nothing. */
export async function quoteChange(
  accountId: string,
  body: ChangeChoice,
  signal?: AbortSignal,
): Promise<ChangeQuote> {
  return unwrap(
    await api.POST("/v1/accounts/{accountId}/subscription/change-quote", {
      ...account(accountId),
      body,
      signal,
    }),
  );
}

/** The plan the owner chose and has not paid for, priced now; null when there is none, or it cannot be bought. */
export async function getChosenPlan(accountId: string, signal?: AbortSignal): Promise<ChosenPlan | null> {
  return unwrap(await api.GET("/v1/accounts/{accountId}/chosen-plan", { ...account(accountId), signal })).chosen;
}

export async function setChosenPlan(accountId: string, body: components["schemas"]["PlanChoiceDto"]): Promise<ChosenPlan | null> {
  return unwrap(await api.PUT("/v1/accounts/{accountId}/chosen-plan", { ...account(accountId), body })).chosen;
}

export async function clearChosenPlan(accountId: string): Promise<void> {
  unwrap(await api.DELETE("/v1/accounts/{accountId}/chosen-plan", account(accountId)));
}

/** The packages on sale and the VAT note: the same list the landing shows. */
export async function listPackages(signal?: AbortSignal): Promise<PublicPackages> {
  return unwrap(await api.GET("/v1/packages", { signal }));
}

/** `startKey` names this attempt: sending it again (a retry, a double click) never charges twice. */
export async function startSubscription(
  accountId: string,
  body: SubscriptionChoice & { startKey: string },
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

/** Pays for the next period now; a real provider answers with a page to pay on. */
export async function payNextPeriod(accountId: string): Promise<Subscription> {
  return unwrap(await api.POST("/v1/accounts/{accountId}/subscription/next-period", account(accountId)));
}

/** Gives up on a first payment still waiting; answers `active` when it was paid just before. */
export async function cancelFirstPayment(accountId: string): Promise<Subscription> {
  return unwrap(await api.POST("/v1/accounts/{accountId}/subscription/cancel-payment", account(accountId)));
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
