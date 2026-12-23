/**
 * The steps of onboarding and which comes next (docs/features/onboarding.md). Pure: what each step
 * needs is worked out from the data by `Onboarding`, and only put in order here.
 */

/** In the order the owner takes them. */
export const ONBOARDING_STEPS = ["team", "brief", "brand", "store"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

/** Whether an account is held to onboarding now: opened with it, not finished, its workspace still there, and the flag on. */
export function onboards(account: { onboardingFrom: Date | null; onboardedAt: Date | null; onboardingWorkspaceId: string | null }, flagOn: boolean): boolean {
  return flagOn && account.onboardingFrom !== null && account.onboardedAt === null && account.onboardingWorkspaceId !== null;
}

/** The first step not done, or null when every one is. A step left out (its feature off) counts as done. */
export function nextStep(done: Readonly<Record<OnboardingStep, boolean>>): OnboardingStep | null {
  return ONBOARDING_STEPS.find((step) => !done[step]) ?? null;
}
