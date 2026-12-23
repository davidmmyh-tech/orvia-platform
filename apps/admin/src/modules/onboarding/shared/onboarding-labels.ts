import type { components } from "@orvistra/api-client";

/** The admin's words for onboarding's steps, written in place (the admin is English only). */
export const STEP_LABELS: Record<components["schemas"]["OnboardingStep"] | "finish", string> = {
  team: "Meet the team",
  brief: "Business brief",
  brand: "Brand kit",
  store: "Store address",
  finish: "Finish",
};
