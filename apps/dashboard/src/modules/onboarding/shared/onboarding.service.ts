import type { components } from "@orvistra/api-client";
import { api, unwrap } from "@/lib/api";

/** API calls of the onboarding module. Its state is read in `me`. */

export type Onboarding = components["schemas"]["OnboardingDto"];
export type OnboardingStep = components["schemas"]["OnboardingStep"];

const at = (accountId: string) => ({ params: { path: { accountId } } });

export async function introSeen(accountId: string): Promise<void> {
  unwrap(await api.POST("/v1/accounts/{accountId}/onboarding/intro", at(accountId)));
}

export async function finishOnboarding(accountId: string): Promise<void> {
  unwrap(await api.POST("/v1/accounts/{accountId}/onboarding/finish", at(accountId)));
}
