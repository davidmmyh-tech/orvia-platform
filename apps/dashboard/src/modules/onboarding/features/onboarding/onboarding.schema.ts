/**
 * Which step the onboarding page shows (docs/features/onboarding.md). Pure: the steps and whether
 * each is done come from the API in `me`.
 */
import type { Onboarding, OnboardingStep } from "../../shared/onboarding.service";

export type Shown = OnboardingStep | "done";

/**
 * The step asked for in the address when it can be opened (one already done, or the first not
 * done), else the first not done; "done" once every step is.
 */
export function stepToShow(onboarding: Onboarding, asked: OnboardingStep | undefined): Shown {
  const keys = onboarding.steps.map((step) => step.key);
  const open = onboarding.steps.find((step) => !step.done)?.key;
  const reachable = open ? keys.indexOf(open) : keys.length - 1;
  if (asked && keys.includes(asked) && keys.indexOf(asked) <= reachable) return asked;
  return open ?? "done";
}

/** The step after this one, or "done" after the last. */
export function stepAfter(onboarding: Onboarding, step: OnboardingStep): Shown {
  const keys = onboarding.steps.map((s) => s.key);
  return keys[keys.indexOf(step) + 1] ?? "done";
}

/** The step before this one, or null on the first. */
export function stepBefore(onboarding: Onboarding, step: Shown): OnboardingStep | null {
  const keys = onboarding.steps.map((s) => s.key);
  const at = step === "done" ? keys.length : keys.indexOf(step);
  return keys[at - 1] ?? null;
}

/** Validates the `step` search parameter. */
export function readStep(value: unknown): OnboardingStep | undefined {
  return value === "team" || value === "brief" || value === "brand" || value === "store" ? value : undefined;
}
