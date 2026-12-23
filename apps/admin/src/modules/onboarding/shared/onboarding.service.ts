import type { components } from "@orvistra/api-client";
import { queryOptions } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

/** API calls of the admin's onboarding views (onboarding.md). */

export type OnboardingSummary = components["schemas"]["OnboardingSummaryDto"];
export type AccountOnboarding = components["schemas"]["AccountOnboardingDto"];

export async function getOnboardingSummary(signal?: AbortSignal): Promise<OnboardingSummary> {
  return unwrap(await api.GET("/v1/admin/onboarding/summary", { signal }));
}

export async function getAccountOnboarding(accountId: string, signal?: AbortSignal): Promise<AccountOnboarding> {
  return unwrap(await api.GET("/v1/admin/customer-accounts/{accountId}/onboarding", { params: { path: { accountId } }, signal }));
}

export async function skipOnboarding(accountId: string): Promise<void> {
  unwrap(await api.POST("/v1/admin/customer-accounts/{accountId}/onboarding/skip", { params: { path: { accountId } } }));
}

export const onboardingSummaryQuery = queryOptions({
  queryKey: ["onboarding-summary"],
  queryFn: ({ signal }) => getOnboardingSummary(signal),
});

export const accountOnboardingQuery = (accountId: string) =>
  queryOptions({
    queryKey: ["customer-accounts", accountId, "onboarding"],
    queryFn: ({ signal }) => getAccountOnboarding(accountId, signal),
  });
